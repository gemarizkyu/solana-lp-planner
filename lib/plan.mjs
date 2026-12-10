// LP planning engine (fresh implementation for the LP Planner).
//
// Given a token pair (tickers or mint addresses), a position size, a
// horizon in days and a fee tier, this builds a fee-vs-impermanent-loss
// plan for the top Solana DEX pools of that pair, from live CoinGecko
// onchain data plus read-only Solana RPC checks.
//
// Math (all labelled in the output):
//   fee APR      = 24h volume x fee% x 365 / pool liquidity
//   backtest     = over the last N daily candles of the pool:
//     fees       = sum(daily volume) x fee% x (position / liquidity)
//     IL         = 2*sqrt(r)/(1+r) - 1,  r = close_end / close_start
//     net        = fees + IL   (IL is negative or zero, vs. just holding)
// The price ratio r is unit-free, so the IL figure holds whichever
// denomination CoinGecko returns the OHLCV closes in.

import { getPoolOwner, DEX_PROGRAMS } from './solana.mjs';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Well-known Solana mint addresses. CoinGecko /search cannot resolve
// these reliably on its own: native SOL has no mint on its coin page
// (the mint belongs to Wrapped SOL, symbol WSOL), so a plain search for
// "SOL" can land on an unrelated coin. Anything not listed here still
// goes through /search + /coins.
const KNOWN_MINTS = {
  SOL: 'So11111111111111111111111111111111111111112',
  WSOL: 'So11111111111111111111111111111111111111112',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  RAY: '4k3Dyjzvzp8eMZWUXbBCjEvwSkfaJJjPYtS9ZsBpEabT',
};

function mintFromRelId(id) {
  return typeof id === 'string' && id.startsWith('solana_') ? id.slice(7) : null;
}

function dexLabelFromRel(dexId) {
  if (!dexId) return null;
  const map = {
    raydium: 'Raydium',
    'raydium-clmm': 'Raydium CLMM',
    orca: 'Orca',
    meteora: 'Meteora',
    'meteora-dlmm': 'Meteora DLMM',
    pump: 'Pump.fun',
    raydium_cpmm: 'Raydium CPMM',
    zerofi: 'ZeroFi',
    lifinity: 'Lifinity',
  };
  return map[String(dexId).toLowerCase()] || String(dexId);
}

async function resolveToken(input, cg) {
  const q = String(input || '').trim();
  const known = KNOWN_MINTS[q.toUpperCase()];
  const mint = known || (BASE58.test(q) ? q : null);
  if (mint) {
    // Raw mint address (or known alias): get the symbol from CoinGecko
    // token info.
    try {
      const info = await cg.token(mint);
      const attr = info?.data?.attributes || {};
      return {
        input: q,
        mint,
        symbol: (attr.symbol || q.slice(0, 6)).toUpperCase(),
        name: attr.name || attr.symbol || q,
        coinId: null,
      };
    } catch {
      return { input: q, mint, symbol: q.slice(0, 6), name: q, coinId: null };
    }
  }
  // Ticker / name: search, then take the first coin with a Solana mint.
  // Exact symbol matches go first — otherwise "SOL" can resolve to an
  // unrelated low-cap coin that merely mentions SOL.
  const found = await cg.search(q);
  const coins = (found?.coins || []).sort((x, y) => {
    const ex = (c) => (String(c.symbol || '').toUpperCase() === q.toUpperCase() ? 0 : 1);
    return ex(x) - ex(y);
  });
  for (const c of coins) {
    try {
      const page = await cg.coin(c.id);
      const mint = page?.platforms?.solana;
      if (mint && BASE58.test(mint)) {
        return {
          input: q,
          mint,
          symbol: (c.symbol || page.symbol || q).toUpperCase(),
          name: c.name || page.name || q,
          coinId: c.id,
        };
      }
    } catch {
      // try the next search hit
    }
  }
  throw new Error(
    `Token "${q}" not found on CoinGecko with a Solana mint — try a mint address instead.`,
  );
}

function pickPairPools(pools, mintA, mintB) {
  return (pools || []).filter((p) => {
    const rel = p.relationships || {};
    const base = mintFromRelId(rel.base_token?.data?.id);
    const quote = mintFromRelId(rel.quote_token?.data?.id);
    return (
      (base === mintA && quote === mintB) || (base === mintB && quote === mintA)
    );
  });
}

function ilPct(r) {
  if (!Number.isFinite(r) || r <= 0) return null;
  return (2 * Math.sqrt(r)) / (1 + r) - 1;
}

async function planPool(pool, { cg, sizeUsd, days, feePct }) {
  const attr = pool.attributes || {};
  const rel = pool.relationships || {};
  const address = attr.address;
  const liquidity = Number(attr.reserve_in_usd) || 0;
  const vol24h = Number(attr.volume_usd?.h24) || 0;
  const createdAt = attr.pool_created_at ? new Date(attr.pool_created_at) : null;
  const ageDays = createdAt
    ? Math.max(0, Math.floor((Date.now() - createdAt.getTime()) / 86400000))
    : null;

  const [detail, ohlcv, owner] = await Promise.all([
    cg.pool(address).catch(() => null),
    cg.poolOhlcvDay(address, { limit: Math.min(90, days + 2) }).catch(() => null),
    getPoolOwner(address),
  ]);

  const dAttr = detail?.data?.attributes || attr;
  // CoinGecko sometimes reports the pool's own fee; otherwise the
  // user-chosen tier is used and labelled as an assumption.
  const cgFee = dAttr.fee_percentage != null ? Number(dAttr.fee_percentage) : null;
  const feeUsed = cgFee != null && cgFee > 0 ? cgFee / 100 : feePct;
  const feeSource = cgFee != null && cgFee > 0 ? 'coingecko' : 'assumption';

  const candles = ohlcv?.data?.attributes?.ohlcv_list || [];
  const closes = candles.map((c) => Number(c[4])).filter((v) => Number.isFinite(v) && v > 0);
  const volumes = candles.map((c) => Number(c[5])).filter((v) => Number.isFinite(v) && v >= 0);

  let backtest = null;
  if (closes.length >= 2) {
    const n = Math.min(days, closes.length - 1);
    const start = closes[closes.length - 1 - n];
    const end = closes[closes.length - 1];
    const r = end / start;
    const il = ilPct(r);
    const windowVolumes = volumes.slice(volumes.length - n);
    const sumVol = windowVolumes.reduce((a, b) => a + b, 0);
    const share = liquidity > 0 ? Math.min(1, sizeUsd / liquidity) : 0;
    const feesUsd = sumVol * feeUsed * share;
    const feesPct = sizeUsd > 0 ? feesUsd / sizeUsd : 0;
    backtest = {
      windowDays: n,
      startClose: start,
      endClose: end,
      priceMovePct: (r - 1) * 100,
      ilPct: il != null ? il * 100 : null,
      ilUsd: il != null ? il * sizeUsd : null,
      feesUsd,
      feesPct: feesPct * 100,
      netPct: (feesPct + (il || 0)) * 100,
      netUsd: feesUsd + (il != null ? il * sizeUsd : 0),
      sumVolumeUsd: sumVol,
      sharePct: share * 100,
    };
  }

  const feeAprPct = liquidity > 0 ? ((vol24h * feeUsed * 365) / liquidity) * 100 : null;
  const turnoverPct = liquidity > 0 ? (vol24h / liquidity) * 100 : null;

  const dexFromChain = owner?.dex || null;
  const dexFromCg = dexLabelFromRel(rel.dex?.data?.id);
  const dex = dexFromChain || dexFromCg || 'Unknown DEX';

  const flags = [];
  if (liquidity > 0 && liquidity < 100000) flags.push('Likuiditas rendah (< $100rb) — slippage & risiko pool tinggi.');
  if (ageDays != null && ageDays < 30) flags.push(`Pool baru (${ageDays} hari) — riwayat pendek, angka backtest kurang bisa dipercaya.`);
  if (backtest && Math.abs(backtest.priceMovePct) > 20)
    flags.push(`Harga bergerak ${backtest.priceMovePct.toFixed(1)}% dalam ${backtest.windowDays} hari — IL besar.`);
  if (turnoverPct != null && turnoverPct < 5)
    flags.push('Volume 24j tipis dibanding likuiditas — fee APR rendah.');
  if (sizeUsd > liquidity && liquidity > 0)
    flags.push('Posisi lebih besar dari likuiditas pool — share fee dibatasi 100%.');
  if (owner?.exists === false) flags.push('Alamat pool tidak ditemukan di chain Solana (getAccountInfo kosong).');
  if (!closes.length) flags.push('Tidak ada data OHLCV dari CoinGecko untuk pool ini — backtest tidak tersedia.');

  return {
    poolAddress: address,
    name: attr.name || `${dex} pool`,
    dex,
    dexOnchain: dexFromChain,
    dexSource: dexFromChain ? 'solana-rpc' : 'coingecko',
    poolOnchain: owner?.exists === true,
    poolOwnerProgram: owner?.owner || null,
    liquidityUsd: liquidity,
    volume24hUsd: vol24h,
    priceChange24hPct: Number(attr.price_change_percentage?.h24) || null,
    fdvUsd: Number(attr.fdv_usd) || null,
    createdAt: attr.pool_created_at || null,
    ageDays,
    feePctUsed: feeUsed * 100,
    feeSource,
    feeAprPct,
    turnover24hPct: turnoverPct,
    backtest,
    flags,
    source: 'coingecko',
  };
}

export async function planPair({
  tokenA,
  tokenB,
  sizeUsd = 1000,
  days = 30,
  feePct = 0.0025,
  maxPools = 3,
  cg,
}) {
  const generatedAt = new Date().toISOString();
  const [a, b] = await Promise.all([
    resolveToken(tokenA, cg),
    resolveToken(tokenB, cg),
  ]);
  if (a.mint === b.mint) throw new Error('Token A dan token B sama — pilih dua token berbeda.');

  let list = await cg.tokenPools(a.mint);
  let pairPools = pickPairPools(list?.data, a.mint, b.mint);
  if (!pairPools.length) {
    list = await cg.tokenPools(b.mint);
    pairPools = pickPairPools(list?.data, a.mint, b.mint);
  }
  if (!pairPools.length) {
    throw new Error(
      `Tidak ada pool ${a.symbol}/${b.symbol} di Solana yang tercatat di CoinGecko — coba pair lain (mis. SOL/USDC).`,
    );
  }

  pairPools.sort(
    (x, y) => Number(y.attributes?.reserve_in_usd || 0) - Number(x.attributes?.reserve_in_usd || 0),
  );
  const chosen = pairPools.slice(0, maxPools);

  const [pools] = await Promise.all([
    Promise.all(chosen.map((p) => planPool(p, { cg, sizeUsd, days, feePct }))),
  ]);

  pools.sort((x, y) => (y.backtest?.netPct ?? -Infinity) - (x.backtest?.netPct ?? -Infinity));
  const best = pools.find((p) => p.backtest) || pools[0];

  return {
    pair: `${a.symbol}/${b.symbol}`,
    tokens: {
      a: { input: a.input, mint: a.mint, symbol: a.symbol, name: a.name, coinId: a.coinId },
      b: { input: b.input, mint: b.mint, symbol: b.symbol, name: b.name, coinId: b.coinId },
    },
    inputs: { sizeUsd, days, feePct: feePct * 100, maxPools },
    generatedAt,
    pools,
    bestPoolAddress: best?.poolAddress || null,
    assumptions: [
      'Fee dihitung dari tier yang dipakai pool (bila CoinGecko melaporkannya) atau tier pilihanmu; fee pool asli bisa berbeda per DEX.',
      'Backtest memakai volume harian & harga penutupan 30 hari terakhir dari CoinGecko; likuiditas dianggap tetap selama periode.',
      'Fee dibagikan proporsional dengan pangsa likuiditasmu (posisi / likuiditas pool).',
      'IL dihitung vs. sekadar memegang kedua token (hold), untuk LP 50/50.',
      'Angka masa lalu bukan janji hasil masa depan — ini alat ukur risiko, bukan saran investasi.',
    ],
    sources: {
      market: 'coingecko',
      onchain: 'solana-rpc',
      attribution: 'Market data by CoinGecko',
    },
  };
}

export { DEX_PROGRAMS };
