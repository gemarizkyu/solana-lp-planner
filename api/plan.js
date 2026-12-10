// Vercel Serverless Function: POST /api/plan
//
// Runs the LP planning engine server-side. The CoinGecko Analyst key lives
// ONLY as a server environment variable (COINGECKO_API_KEY) on the Vercel
// project — it is never sent to the browser and never appears in any
// response. Same engine as cli.mjs / server.mjs.

import { makeClient } from '../lib/coingecko.mjs';
import { planPair } from '../lib/plan.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};

  const sizeUsd = Number(body.sizeUsd) || 1000;
  const days = Number(body.days) || 30;
  const feePct = Number(body.feePct) || 0.25;
  if (!body.tokenA || !body.tokenB || sizeUsd <= 0 || days < 2 || days > 90 || feePct <= 0 || feePct > 5) {
    res.status(400).json({ error: 'invalid input: need tokenA, tokenB, sizeUsd>0, days 2..90, feePct 0..5' });
    return;
  }

  try {
    const cg = makeClient({ apiKey: process.env.COINGECKO_API_KEY || '' });
    const result = await planPair({
      tokenA: String(body.tokenA),
      tokenB: String(body.tokenB),
      sizeUsd,
      days,
      feePct: feePct / 100,
      maxPools: Math.min(3, Number(body.maxPools) || 3),
      cg,
    });
    res.status(200).json(result);
  } catch (e) {
    res.status(400).json({ error: e.message || 'planning failed' });
  }
}
