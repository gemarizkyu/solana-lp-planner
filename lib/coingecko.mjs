// CoinGecko client (fresh implementation for the LP Planner).
//
// Two modes:
//  - direct: Node (CLI / local server / Vercel function) calls
//    pro-api.coingecko.com with the Analyst key from COINGECKO_API_KEY.
//    Without a key it uses the public api.coingecko.com tier instead.
//  - proxy: the browser calls /api/coingecko?path=... on our own server,
//    which forwards with the server-side key (see api/coingecko.js).
//    The key never reaches the browser.
//
// Only the endpoints this planner needs are implemented.

const PRO_HOST = 'https://pro-api.coingecko.com/api/v3';
const PUB_HOST = 'https://api.coingecko.com/api/v3';

export function makeClient({ apiKey = '', fetchImpl = fetch } = {}) {
  const host = apiKey ? PRO_HOST : PUB_HOST;

  async function get(path, params = {}, { retries = 3 } = {}) {
    const qs = new URLSearchParams(params);
    const url = `${host}${path}${qs.toString() ? `?${qs}` : ''}`;
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetchImpl(url, {
          headers: {
            Accept: 'application/json',
            ...(apiKey ? { 'x-cg-pro-api-key': apiKey } : {}),
          },
          signal: ctrl.signal,
        });
        const text = await res.text();
        let body = null;
        try {
          body = JSON.parse(text);
        } catch {
          body = null;
        }
        if (res.status === 429 && attempt < retries) {
          const wait = Math.min(
            15000,
            (Number(res.headers.get('retry-after')) || 2) * 1000 * (attempt + 1),
          );
          await new Promise((r) => setTimeout(r, wait));
          continue;
        }
        if (!res.ok) {
          const err = new Error(`CoinGecko ${res.status} on ${path}`);
          err.status = res.status;
          err.body = body;
          throw err;
        }
        return body;
      } catch (e) {
        lastErr = e;
        if (e.status && e.status !== 429) throw e;
        if (attempt < retries && (e.name === 'AbortError' || e.status === 429)) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        throw e;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr;
  }

  return {
    tier: apiKey ? 'analyst' : 'public',
    // Resolve a ticker/name to CoinGecko coin entries.
    search: (query) => get('/search', { query }),
    // Full coin page (platforms.solana holds the mint address).
    coin: (id) =>
      get(`/coins/${encodeURIComponent(id)}`, {
        localization: 'false',
        tickers: 'false',
        market_data: 'false',
        community_data: 'false',
        developer_data: 'false',
        sparkline: 'false',
      }),
    // Token info by mint (name/symbol) on Solana.
    token: (mint) => get(`/onchain/networks/solana/tokens/${mint}`),
    // Top pools for a token on Solana, most liquid first.
    tokenPools: (mint, { page = 1 } = {}) =>
      get(`/onchain/networks/solana/tokens/${mint}/pools`, { page }),
    // One pool by its onchain address.
    pool: (poolAddress) => get(`/onchain/networks/solana/pools/${poolAddress}`),
    // Daily OHLCV for a pool. Returns { data: { attributes: { ohlcv_list } } }.
    poolOhlcvDay: (poolAddress, { limit = 30 } = {}) =>
      get(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/day`, {
        aggregate: 1,
        limit,
        currency: 'usd',
      }),
  };
}
