// Local dev server for the Solana LP Planner.
//
// Serves the static UI and POST /api/plan (same engine as the CLI and the
// Vercel function api/plan.js). Reads COINGECKO_API_KEY from .env.
//
//   node server.mjs          -> http://localhost:3000
//   PORT=4000 node server.mjs

import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { makeClient } from './lib/coingecko.mjs';
import { planPair } from './lib/plan.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

function loadEnv() {
  const p = join(root, '.env');
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
loadEnv();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 100000) reject(new Error('body too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/api/plan' && req.method === 'POST') {
    try {
      const body = JSON.parse(await readBody(req));
      const cg = makeClient({ apiKey: process.env.COINGECKO_API_KEY || '' });
      const result = await planPair({
        tokenA: body.tokenA,
        tokenB: body.tokenB,
        sizeUsd: Number(body.sizeUsd) || 1000,
        days: Number(body.days) || 30,
        feePct: (Number(body.feePct) || 0.25) / 100,
        maxPools: Number(body.maxPools) || 3,
        cg,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // Static files (index.html, app.js, styles.css).
  let path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (path.includes('..')) {
    res.writeHead(400);
    res.end('bad path');
    return;
  }
  const file = join(root, path);
  if (!existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});

server.listen(PORT, () => {
  console.log(`LP Planner dev server: http://localhost:${PORT}`);
});
