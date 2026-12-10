// CLI for the Solana LP Planner.
//
//   node cli.mjs SOL USDC --size 1000 --days 30 --fee 0.25 [--json] [--pools 3]
//   node cli.mjs <mintA> <mintB> ...
//
// Reads COINGECKO_API_KEY from .env (same folder) when present; without it
// the public CoinGecko tier is used and some onchain endpoints may 401.

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { makeClient } from './lib/coingecko.mjs';
import { planPair } from './lib/plan.mjs';

const root = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const p = join(root, '.env');
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
loadEnv();

function parseArgs(argv) {
  const out = { size: 1000, days: 30, fee: 0.25, pools: 3, json: false, positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a === '--size') out.size = Number(argv[++i]);
    else if (a === '--days') out.days = Number(argv[++i]);
    else if (a === '--fee') out.fee = Number(argv[++i]);
    else if (a === '--pools') out.pools = Number(argv[++i]);
    else if (!a.startsWith('--')) out.positional.push(a);
  }
  return out;
}

const fmtUsd = (v) =>
  v == null || !Number.isFinite(v)
    ? 'n/a'
    : '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const fmtPct = (v) =>
  v == null || !Number.isFinite(v) ? 'n/a' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;

function toMarkdown(r) {
  const lines = [];
  lines.push(`# LP Plan — ${r.pair}`);
  lines.push('');
  lines.push(`Posisi: **${fmtUsd(r.inputs.sizeUsd)}** · Horizon: **${r.inputs.days} hari** · Fee tier: **${r.inputs.feePct}%**`);
  lines.push(`Dibuat: ${r.generatedAt} · Market data by CoinGecko`);
  lines.push('');
  lines.push(`## Token`);
  for (const t of [r.tokens.a, r.tokens.b]) {
    lines.push(
      `- **${t.symbol}** (${t.name}) — mint \`${t.mint}\``,
    );
  }
  lines.push('');
  lines.push('## Perbandingan pool');
  lines.push('');
  lines.push('| Pool | DEX | Likuiditas | Vol 24j | Fee APR | Fee (horizon) | IL (horizon) | Net (horizon) |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---:|');
  for (const p of r.pools) {
    const bt = p.backtest;
    lines.push(
      `| ${p.name} | ${p.dex} | ${fmtUsd(p.liquidityUsd)} | ${fmtUsd(p.volume24hUsd)} | ${fmtPct(p.feeAprPct)} | ${bt ? fmtUsd(bt.feesUsd) + ' (' + fmtPct(bt.feesPct) + ')' : 'n/a'} | ${bt ? fmtUsd(bt.ilUsd) + ' (' + fmtPct(bt.ilPct) + ')' : 'n/a'} | **${bt ? fmtUsd(bt.netUsd) + ' (' + fmtPct(bt.netPct) + ')' : 'n/a'}** |`,
    );
  }
  lines.push('');
  for (const p of r.pools) {
    lines.push(`### ${p.name} — ${p.dex}`);
    lines.push(`- Alamat pool: \`${p.poolAddress}\` (terverifikasi onchain: ${p.poolOnchain ? 'ya' : 'tidak/belum'})`);
    lines.push(`- Fee dipakai: ${p.feePctUsed}% (sumber: ${p.feeSource === 'coingecko' ? 'CoinGecko' : 'asumsi/pilihanmu'})`);
    if (p.backtest) {
      lines.push(`- Backtest ${p.backtest.windowDays} hari: harga ${fmtPct(p.backtest.priceMovePct)}, volume ${fmtUsd(p.backtest.sumVolumeUsd)}, pangsa likuiditasmu ${p.backtest.sharePct.toFixed(2)}%`);
    }
    if (p.ageDays != null) lines.push(`- Umur pool: ${p.ageDays} hari`);
    for (const f of p.flags) lines.push(`- ⚠️ ${f}`);
    lines.push('');
  }
  lines.push('## Asumsi');
  for (const a of r.assumptions) lines.push(`- ${a}`);
  lines.push('');
  lines.push('_Market data by CoinGecko. Solana data from public Solana RPC._');
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [tokenA, tokenB] = args.positional;
  if (!tokenA || !tokenB) {
    console.error('Usage: node cli.mjs <tokenA> <tokenB> [--size 1000] [--days 30] [--fee 0.25] [--pools 3] [--json]');
    console.error('Example: node cli.mjs SOL USDC --size 1000 --days 30');
    process.exit(2);
  }
  if (!Number.isFinite(args.size) || args.size <= 0) throw new Error('--size harus > 0');
  if (!Number.isFinite(args.days) || args.days < 2 || args.days > 90) throw new Error('--days 2..90');
  if (!Number.isFinite(args.fee) || args.fee <= 0 || args.fee > 5) throw new Error('--fee 0..5 (%)');

  const cg = makeClient({ apiKey: process.env.COINGECKO_API_KEY || '' });
  const result = await planPair({
    tokenA,
    tokenB,
    sizeUsd: args.size,
    days: args.days,
    feePct: args.fee / 100,
    maxPools: args.pools,
    cg,
  });
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else console.log(toMarkdown(result));
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
