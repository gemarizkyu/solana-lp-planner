# Solana LP Planner — Fee Income vs Impermanent Loss

> **Built for the CoinGecko × Superteam “Long Tail” hackathon — Trading & Financial Markets track (1–15 Dec 2026).**
> Live demo: https://solana-lp-planner.vercel.app

Pick a Solana token pair (e.g. `SOL/USDC`), a position size, a horizon and a
fee tier. LP Planner finds the top DEX pools for that pair and, from **live
CoinGecko onchain data**, answers the one question every LP actually asks:

> *“If I had put $X in this pool N days ago, what would the fees have paid
> me — and what would impermanent loss have taken away?”*

Each pool gets a **fee APR** (from 24h volume), a **backtest** over the last
7/14/30 days (fees earned vs IL, in USD and %), and **risk flags**
(low liquidity, young pool, big price move, thin volume). Pools are ranked
by net backtest return so the best pool for the pair is obvious — with the
caveats printed next to the number, not hidden.

The tool is **read-only**: no wallet, no signing, no transactions. It shows
how a position *would have* performed; past numbers are not a promise.

![LP Plan — SOL/USDC](screenshots/shot-sol-usdc.png)
![LP Plan — BONK/SOL](screenshots/shot-bonk-sol.png)
![Landing](screenshots/shot-landing.png)

## Quick start

No build step, no dependencies — Node 20+ only.

```bash
git clone https://github.com/gemarizkyu/solana-lp-planner.git
cd solana-lp-planner

# Web UI (same engine as the CLI)
node server.mjs            # -> http://localhost:3000

# CLI — prints the plan as Markdown
node cli.mjs SOL USDC --size 1000 --days 30 --fee 0.25
node cli.mjs BONK SOL --size 500 --days 14 --fee 0.25
node cli.mjs SOL USDC --json   # raw plan JSON
```

Optional key (copy `.env.example` to `.env`):

```bash
COINGECKO_API_KEY=   # Analyst plan: full onchain pool + OHLCV data
```

The planner works without a key on the public CoinGecko tier, but most
onchain endpoints (pools, OHLCV) return 401 there, so plans will be
incomplete. With the complimentary Analyst key (hackathon access, valid
until 31 Dec 2026) everything is live.

## How CoinGecko API is used

CoinGecko is the core data source — every market figure comes from it:

| Call | What it powers |
| --- | --- |
| `GET /search?query=` | Resolves a ticker/name to a CoinGecko coin id |
| `GET /coins/{id}` | Coin page: the Solana mint address for a ticker |
| `GET /onchain/networks/solana/tokens/{address}` | Token info: symbol/name for a raw mint address |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Top pools for a token; filtered to the requested pair, ranked by liquidity |
| `GET /onchain/networks/solana/pools/{address}` | Pool detail: liquidity, 24h volume, price change, creation date |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/day` | Daily OHLCV (closes + volumes) → the fee/IL backtest |

**Verified during the build (11 Dec 2026):** on the public tier the onchain
pool and OHLCV endpoints 401 for most tokens, and `/search` for `SOL` can
resolve to an unrelated coin (native SOL has no mint on its coin page — the
mint belongs to Wrapped SOL). The planner handles this honestly: well-known
mints (SOL, USDC, USDT, JUP, BONK, RAY) are resolved directly, search hits
are re-ranked so exact symbol matches win, and any figure that could not be
fetched is shown as unavailable instead of invented.

Market data by CoinGecko, attributed wherever it is shown.

## How Solana is used

Solana is the verification layer — the DEX label on every pool is checked
onchain, not taken on trust:

| Call (public RPC, fallback chain) | What it powers |
| --- | --- |
| `getAccountInfo` (pool address) | The pool account's owning program → DEX identity (Raydium AMM, Raydium CLMM, Orca Whirlpool, Meteora DLMM, Orca Legacy AMM). A pool whose address has no account onchain is flagged. |

No wallet is connected, nothing is signed, and no transaction is ever sent.
All Solana reads go through public RPC endpoints
(`api.mainnet-beta.solana.com`, `solana-rpc.publicnode.com`,
`solana.drpc.org`) with timeout + fallback.

## How the numbers work

Deterministic, no black box — see `lib/plan.mjs`:

| Figure | Formula |
| --- | --- |
| Fee APR | 24h volume × fee% × 365 / pool liquidity |
| Backtest fees | Σ daily volume over the window × fee% × (position / liquidity) |
| Impermanent loss | 2√r / (1+r) − 1, where r = close_end / close_start (50/50 LP vs holding) |
| Net | fees + IL, in USD and % of the position |

Assumptions printed with every plan: the fee tier is the pool's own fee
when CoinGecko reports it, otherwise the tier you chose; liquidity is
assumed constant over the window; fees are shared in proportion to your
share of the pool's liquidity.

## Project layout

```
index.html / styles.css / app.js   Web UI (static)
lib/
  plan.mjs       Planning engine (shared by UI, server and CLI)
  coingecko.mjs  CoinGecko client (public tier + Analyst key, 429 retry)
  solana.mjs     Solana RPC client (fallback chain, DEX program map)
cli.mjs            CLI: prints the plan as Markdown or JSON
server.mjs         Local dev server (serves the UI + POST /api/plan)
api/
  plan.js          Vercel serverless function (same engine, key server-side)
  coingecko.js     Vercel serverless proxy: /api/coingecko?path= (allowlisted)
docs/demo-script.md  Shot list + script for the ≤3-minute demo video
```

## Known limitations

- **CoinGecko onchain endpoints need the Analyst key for most tokens** on
  the public tier (verified 11 Dec 2026). Without it, pool/OHLCV calls 401
  and the plan reports the pool as unavailable instead of guessing.
- **The pool's own fee % is not always reported** by CoinGecko — when it
  isn't, the plan uses the fee tier you selected and labels it an
  assumption. Actual pool fees vary by DEX and tick spacing.
- **Backtest window follows data availability.** If a pool has fewer daily
  candles than the horizon you asked for, the backtest uses what's there
  and reports the actual window in days.
- **Public Solana RPC is rate-limited and partly restricted.**
  `solana.drpc.org` answers "chain is not available on free plan" and
  `solana-rpc.publicnode.com` requires a personal token for some methods,
  so `getAccountInfo` effectively runs on `api.mainnet-beta.solana.com`;
  when it fails the DEX label falls back to CoinGecko's and the pool is
  marked "not verified onchain". `getTokenSupply` is not used: the public
  endpoint answers a stale 0 for Wrapped SOL (verified 11 Dec 2026).
- **Prices are point-in-time.** Every plan is stamped with its generation
  time; re-run for fresh data.

## Attribution

Market data by [CoinGecko](https://www.coingecko.com/en/api). Solana data
from public Solana RPC. Built during the CoinGecko × Superteam “Long Tail”
hackathon, 10–11 Dec 2026. MIT licensed.
