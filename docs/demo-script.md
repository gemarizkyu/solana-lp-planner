# Demo video — shot list & script (≤ 3 minutes)

Record this yourself by screen-recording the live demo
(https://solana-lp-planner.vercel.app) — no voice-over software needed, a
phone mic over the recording is fine. Keep it under 3:00; the cut below
runs about **2:10**.

## Shot list

| # | Shot | What to show |
| --- | --- | --- |
| 1 | Landing (0:00–0:15) | Demo URL, headline, example chips (SOL/USDC, JUP/USDC, BONK/SOL, RAY/SOL) |
| 2 | SOL/USDC plan (0:15–0:55) | Click SOL/USDC → progress → comparison table: Orca +49.94% net vs Raydium AMM +1.39% — same pair, very different pools |
| 3 | Best pool card (0:55–1:25) | Scroll to the Orca card: $14.3M liquidity, $77.4M 24h volume, fee $512.72 vs IL −$13.29 in 30 days; point at the "TERBAIK (net)" badge and the risk flag |
| 4 | Second pair (1:25–1:50) | Click BONK/SOL → 14-day horizon: +7.60% net on the top Orca pool, and a pool that lost money (−0.20%) — the comparison is the point |
| 5 | Assumptions & sources (1:50–2:00) | Open "Asumsi & sumber data": fee-tier assumption, constant-liquidity assumption, "Market data by CoinGecko", DEX verified onchain |
| 6 | Close (2:00–2:10) | Footer: GitHub repo link, "Read-only: tanpa wallet, tanpa tanda tangan, tanpa transaksi" |

## Script (read while recording)

> **0:00** — "This is Solana LP Planner, my entry for the CoinGecko ×
> Superteam Long Tail hackathon, Trading track. It answers one question for
> liquidity providers: if I had put money in this pool, what would the fees
> have paid — and what would impermanent loss have taken?"
>
> **0:15** — "SOL and USDC, a thousand dollars, thirty days. [click] Three
> pools for the same pair — and look at the spread. Orca nets plus fifty
> percent; the Raydium AMM pool barely plus one. Same pair, very different
> pools. That is why you compare before you deposit."
>
> **0:55** — "The Orca card breaks it down: fourteen million in liquidity,
> seventy-seven million in daily volume. Thirty days of fees, five hundred
> twelve dollars — against thirteen dollars of impermanent loss, because SOL
> moved thirty-nine percent and the fee income dwarfed it. The flag is honest
> too: a big price move means big IL risk."
>
> **1:25** — "Same flow on a memecoin pair — BONK and SOL, fourteen days.
> The top pool nets plus seven-point-six percent. But the third pool loses
> money: thin volume, low liquidity. The planner shows the loser next to the
> winner, on purpose."
>
> **1:50** — "Every assumption is printed: the fee tier, constant liquidity,
> fees shared by your share of the pool. Data by CoinGecko, and the DEX on
> each pool is verified onchain from the pool account's owning program."
>
> **2:00** — "Solana LP Planner — fee versus impermanent loss, from live
> data. Read-only: no wallet, no signing, no transactions. Repo and live
> demo in the description."

## Recording tips

- Record at 1920×1080, browser window maximised, dark mode as-is.
- Use real runs: the SOL/USDC plan takes about 8–10 seconds live — do not
  fake the loading; the wait is part of the demo.
- If a pool shows "tidak terverifikasi onchain" or a flag, keep it in — it
  proves the planner degrades honestly instead of inventing data.
- Export ≤ 3 minutes, upload to YouTube (unlisted is fine) or Loom, and
  paste the link in the Superteam submission.
