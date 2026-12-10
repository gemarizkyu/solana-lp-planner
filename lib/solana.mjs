// Minimal Solana JSON-RPC client (fresh implementation for the LP Planner).
//
// Used for the check CoinGecko cannot answer: getAccountInfo on a pool
// address -> the owning program identifies the DEX onchain (Raydium AMM,
// Orca Whirlpool, Meteora DLMM, ...).
// Nothing is signed, no wallet is connected, no transaction is ever sent.
// Public RPC endpoints are tried in order until one answers.

const RPC_ENDPOINTS = [
  'https://api.mainnet-beta.solana.com',
  'https://solana-rpc.publicnode.com',
  'https://solana.drpc.org',
];

// Known Solana DEX program ids (pool account owner -> DEX label).
export const DEX_PROGRAMS = {
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': 'Raydium AMM',
  'CAMMCzo5YL8w4VFF8KVJXwEzgj5B2aWUqUQqjYbPqL': 'Raydium CLMM',
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3esyKrGD: 'Orca Whirlpool',
  LBUZKhRxPF3XUpBCip4YzTKHuMnYgF2r2k3nqgPzW5s: 'Meteora DLMM',
  '9W959DqEETiGZocYWCQPa45s6xYxNf1WgP6bL8hJ3mU': 'Orca Legacy AMM',
};

async function rpcCall(method, params, { timeoutMs = 8000 } = {}) {
  let lastErr;
  for (const endpoint of RPC_ENDPOINTS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: ctrl.signal,
      });
      const body = await res.json();
      if (body.error) throw new Error(body.error.message || 'RPC error');
      return { endpoint, result: body.result };
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('all Solana RPC endpoints failed');
}

export async function getPoolOwner(poolAddress) {
  try {
    const { result } = await rpcCall('getAccountInfo', [
      poolAddress,
      { encoding: 'base64' },
    ]);
    if (!result || !result.value) return { exists: false, dex: null, owner: null };
    const owner = result.value.owner;
    return { exists: true, owner, dex: DEX_PROGRAMS[owner] || null };
  } catch (e) {
    return { exists: null, dex: null, owner: null, error: String(e.message || e) };
  }
}

export { rpcCall };
