// Front-end for the Solana LP Planner.
// Talks only to our own POST /api/plan (server-side engine). No API key
// ever touches this code — CoinGecko is called server-side.

const $ = (s) => document.querySelector(s);

const fmtUsd = (v) =>
  v == null || !Number.isFinite(v)
    ? 'n/a'
    : '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const fmtPct = (v) =>
  v == null || !Number.isFinite(v) ? 'n/a' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;

function setStatus(msg, busy = false) {
  const el = $('#status');
  el.textContent = msg;
  $('#run-btn').disabled = busy;
}

function renderPoolCard(p, isBest) {
  const bt = p.backtest;
  const card = document.createElement('article');
  card.className = 'pool-card' + (isBest ? ' best' : '');
  card.innerHTML = `
    <h3>${escapeHtml(p.name)} ${isBest ? '<span class="badge">TERBAIK (net)</span>' : ''}</h3>
    <p class="meta">DEX: ${escapeHtml(p.dex)}${p.dexOnchain ? ' · terverifikasi onchain' : ''} · Pool onchain: ${p.poolOnchain ? 'ya' : 'belum terverifikasi'} · Umur: ${p.ageDays != null ? p.ageDays + ' hari' : 'n/a'}</p>
    <p class="addr">Pool: <code>${escapeHtml(p.poolAddress)}</code></p>
    <dl class="stats">
      <div><dt>Likuiditas</dt><dd>${fmtUsd(p.liquidityUsd)}</dd></div>
      <div><dt>Volume 24j</dt><dd>${fmtUsd(p.volume24hUsd)}</dd></div>
      <div><dt>Fee APR (24j)</dt><dd>${fmtPct(p.feeAprPct)}</dd></div>
      <div><dt>Fee dipakai</dt><dd>${p.feePctUsed}% (${p.feeSource === 'coingecko' ? 'dari CoinGecko' : 'asumsi'})</dd></div>
      ${bt ? `
      <div><dt>Harga ${bt.windowDays} hari terakhir</dt><dd>${fmtPct(bt.priceMovePct)}</dd></div>
      <div><dt>Fee ${bt.windowDays} hari</dt><dd>${fmtUsd(bt.feesUsd)} (${fmtPct(bt.feesPct)})</dd></div>
      <div><dt>Impermanent loss</dt><dd class="neg">${fmtUsd(bt.ilUsd)} (${fmtPct(bt.ilPct)})</dd></div>
      <div><dt>Net ${bt.windowDays} hari</dt><dd class="${bt.netPct >= 0 ? 'pos' : 'neg'}"><strong>${fmtUsd(bt.netUsd)} (${fmtPct(bt.netPct)})</strong></dd></div>
      ` : `<div><dt>Backtest</dt><dd>tidak tersedia (tanpa data OHLCV)</dd></div>`}
    </dl>
    ${p.flags.length ? `<ul class="flags">${p.flags.map((f) => `<li>⚠️ ${escapeHtml(f)}</li>`).join('')}</ul>` : '<p class="ok">Tidak ada flag risiko dari pemeriksaan ini.</p>'}
  `;
  return card;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function runPlan() {
  const payload = {
    tokenA: $('#token-a').value.trim(),
    tokenB: $('#token-b').value.trim(),
    sizeUsd: Number($('#size').value),
    days: Number($('#days').value),
    feePct: Number($('#fee').value),
    maxPools: 3,
  };
  if (!payload.tokenA || !payload.tokenB) {
    setStatus('Isi kedua token dulu (ticker atau mint address).');
    return;
  }
  setStatus('Mengambil pool & riwayat harga live dari CoinGecko…', true);
  try {
    const res = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    render(data);
    setStatus('');
  } catch (e) {
    setStatus('Gagal: ' + e.message);
  }
}

function render(r) {
  $('#results').hidden = false;
  $('#pair-title').textContent = `Rencana LP — ${r.pair}`;
  $('#meta').textContent = `Posisi ${fmtUsd(r.inputs.sizeUsd)} · Horizon ${r.inputs.days} hari · Fee tier ${r.inputs.feePct}% · Dibuat ${new Date(r.generatedAt).toLocaleString('id-ID')} · Market data by CoinGecko`;

  const tbody = document.querySelector('#compare tbody');
  tbody.innerHTML = '';
  for (const p of r.pools) {
    const bt = p.backtest;
    const tr = document.createElement('tr');
    if (p.poolAddress === r.bestPoolAddress) tr.className = 'best-row';
    tr.innerHTML = `
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.dex)}</td>
      <td>${fmtUsd(p.liquidityUsd)}</td>
      <td>${fmtUsd(p.volume24hUsd)}</td>
      <td>${fmtPct(p.feeAprPct)}</td>
      <td>${bt ? fmtUsd(bt.feesUsd) + ' (' + fmtPct(bt.feesPct) + ')' : 'n/a'}</td>
      <td class="neg">${bt ? fmtUsd(bt.ilUsd) + ' (' + fmtPct(bt.ilPct) + ')' : 'n/a'}</td>
      <td class="${bt && bt.netPct >= 0 ? 'pos' : 'neg'}"><strong>${bt ? fmtUsd(bt.netUsd) + ' (' + fmtPct(bt.netPct) + ')' : 'n/a'}</strong></td>`;
    tbody.appendChild(tr);
  }

  const cards = $('#pool-cards');
  cards.innerHTML = '';
  for (const p of r.pools) cards.appendChild(renderPoolCard(p, p.poolAddress === r.bestPoolAddress));

  const ul = $('#assumptions');
  ul.innerHTML = '';
  for (const a of r.assumptions) {
    const li = document.createElement('li');
    li.textContent = a;
    ul.appendChild(li);
  }
  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

document.getElementById('plan-form').addEventListener('submit', (e) => {
  e.preventDefault();
  runPlan();
});
document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('#token-a').value = chip.dataset.a;
    $('#token-b').value = chip.dataset.b;
    runPlan();
  });
});

// Deep link for the demo video / screenshots: ?a=SOL&b=USDC&run=1
const params = new URLSearchParams(location.search);
if (params.get('a')) $('#token-a').value = params.get('a');
if (params.get('b')) $('#token-b').value = params.get('b');
if (params.get('size')) $('#size').value = params.get('size');
if (params.get('days')) $('#days').value = params.get('days');
if (params.get('fee')) $('#fee').value = params.get('fee');
if (params.get('run') === '1') runPlan();
