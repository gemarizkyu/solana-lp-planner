# Bahan submission — Superteam Earn (copy-paste ke form)

> Gema yang submit sendiri. Jangan submit atas nama Gema.
> Track: Long Tail: Trading & Financial Markets with Coingecko Data
> Deadline: 16 Des 2026 06:59 WIB · Hasil: 22 Des 2026

## Nama proyek

Solana LP Planner

## Link demo live

https://solana-lp-planner.vercel.app

## Link repo GitHub (publik)

https://github.com/gemarizkyu/solana-lp-planner

## Link video demo (ISI SETELAH REKAM — lihat docs/demo-script.md)

https://www.youtube.com/watch?v=... (isi link YouTube unlisted setelah rekam)

## Pitch 1 baris

LP Planner membandingkan pool DEX Solana untuk satu pair dan menunjukkan, dari data live CoinGecko, berapa fee yang dibayar pool vs berapa yang diambil impermanent loss — supaya LP tahu pool mana yang layak sebelum deposit.

## Peran CoinGecko API

CoinGecko adalah sumber semua data pasar: `/search` + `/coins/{id}` untuk
resolusi ticker ke mint Solana, `/onchain/.../tokens/{address}/pools` untuk
pool teratas tiap pair, `/onchain/.../pools/{address}` untuk likuiditas &
volume 24j, dan `/onchain/.../pools/{address}/ohlcv/day` untuk backtest
fee-vs-IL 7/14/30 hari. Tanpa data CoinGecko, alat ini tidak punya angka
sama sekali. Akses memakai Analyst key (gratis hackathon, sampai 31 Des
2026) yang hanya disimpan sebagai env var server di Vercel — tidak pernah
ada di client-side maupun di repo.

## Penggunaan Solana

Solana dipakai sebagai lapisan verifikasi onchain: setiap alamat pool dicek
lewat `getAccountInfo` di public Solana RPC, dan program pemilik akun pool
(Raydium AMM, Raydium CLMM, Orca Whirlpool, Meteora DLMM, Orca Legacy AMM)
menentukan label DEX yang tampil — bukan sekadar klaim CoinGecko. Pool yang
alamatnya tidak ada di chain di-flag. Read-only: tanpa wallet, tanpa tanda
tangan, tanpa transaksi.

## X handle

@Breecilla

## Yang sudah diverifikasi (11 Des 2026, builder)

- CLI: `node cli.mjs SOL USDC --size 1000 --days 30` → Orca net +49.94%
  (fee $512.72 vs IL −$13.29), Raydium CLMM +30.67%, Raydium AMM +1.39%;
  JUP/USDC dan BONK/SOL juga jalan, semua pool terverifikasi onchain.
- Server lokal: POST /api/plan mengembalikan plan yang sama.
- UI: screenshot live di `screenshots/` (landing, SOL/USDC, BONK/SOL).
- Vercel: deployment READY, build bersih, demo publik
  https://solana-lp-planner.vercel.app (200), proxy /api/coingecko
  terverifikasi mengembalikan data CoinGecko live.
- CATATAN: verifikasi live POST /api/plan di demo Vercel BELUM tuntas —
  satu percobaan tidak mengembalikan output dalam 60 detik dan approval
  runtime-nya timed out (lihat laporan builder). Sebelum submit, buka demo
  dan jalankan sekali SOL/USDC; bila tabel muncul, berarti fungsi live
  bekerja. Bila menggantung, laporkan ke builder (kemungkinan timeout RPC
  Solana dari Vercel).

## Yang masih butuh Gema

1. Rekam video demo ≤3 menit mengikuti `docs/demo-script.md` (6 shot,
   ~2:10), upload ke YouTube (unlisted boleh), isi link di atas.
2. Submit form Superteam di
   https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/
   dengan field-field di atas.
