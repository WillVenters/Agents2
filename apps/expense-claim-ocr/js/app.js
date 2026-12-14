import { EXPENSE_TYPES, FIELD_LABELS, TAXI_REASONS, proposeNominal } from './expenseTypes.js';
import { parseReceipt } from './parser.js';
import { extractText, fileHash } from './ocr.js';
import { lineRecord, outstanding, receiptFileName, toCsv, toJson, totalsByCurrency } from './claimPack.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CLAIMED_KEY = 'onefinance-ocr.claimed';
const HEADER_KEY = 'onefinance-ocr.header';

const state = {
  header: { description: '', ledger: 'GL', ...JSON.parse(localStorage.getItem(HEADER_KEY) || '{}') },
  lines: [],
};
let nextId = 1;
let queue = Promise.resolve();

// ---------- header ----------
const descInput = $('#hdr-description');
descInput.value = state.header.description;
document.querySelector(`input[name=ledger][value=${state.header.ledger === 'PJ' ? 'PJ' : 'GL'}]`).checked = true;
const saveHeader = () => localStorage.setItem(HEADER_KEY, JSON.stringify(state.header));
descInput.addEventListener('input', () => { state.header.description = descInput.value; saveHeader(); });
document.querySelectorAll('input[name=ledger]').forEach((r) => r.addEventListener('change', () => {
  state.header.ledger = r.value;
  saveHeader();
  renderSheetIfOpen();
}));

// ---------- adding receipts ----------
const drop = $('#drop');
const fileInput = $('#file-input');
const statusEl = $('#ocr-status');

['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => addFiles([...e.dataTransfer.files]));
fileInput.addEventListener('change', () => { addFiles([...fileInput.files]); fileInput.value = ''; });
document.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) addFiles(files);
});

$('#add-manual').addEventListener('click', () => {
  const line = blankLine();
  line.typeKey = 'MILEAGE';
  line.status = 'ready';
  line.description = 'Mileage';
  state.lines.push(line);
  render();
});

function blankLine() {
  return {
    id: nextId++, status: 'reading', file: null, fileName: '', previewUrl: '', hash: '', rawText: '', method: '', confidence: null,
    merchant: '', expenseDate: '', currency: 'GBP', amount: null, vatAmount: null, vatRate: null, vatNumber: null,
    typeKey: 'GENERAL', region: 'home', nominalCode: '', nominalLabel: '', description: '', notes: '', extras: {},
    found: {}, duplicateOf: null,
  };
}

function addFiles(files) {
  const accepted = files.filter((f) => /^image\//.test(f.type) || f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  for (const file of accepted) {
    const line = blankLine();
    line.file = file;
    line.fileName = file.name;
    state.lines.push(line);
    // OCR one file at a time: Tesseract is CPU-heavy.
    queue = queue.then(() => readLine(line)).catch(() => {});
  }
  if (accepted.length < files.length) statusEl.textContent = 'Some files were skipped: only images and PDFs can be read.';
  render();
}

async function readLine(line) {
  try {
    line.hash = await fileHash(line.file);
    setStatus(`Reading ${line.fileName}…`);
    const res = await extractText(line.file, (m) => {
      if (m.status === 'recognizing text') setStatus(`Reading ${line.fileName}… ${Math.round(m.progress * 100)}%`);
      else if (m.status) setStatus(`${m.status}…`);
    });
    line.rawText = res.text;
    line.method = res.method;
    line.confidence = res.confidence;
    line.previewUrl = res.preview || '';
    applyParse(line);
    line.status = 'ready';
    setStatus('');
  } catch (err) {
    line.status = 'error';
    line.error = err.message || String(err);
    setStatus('');
  }
  checkDuplicates();
  render();
}

function applyParse(line) {
  const p = parseReceipt(line.rawText);
  Object.assign(line, {
    merchant: p.merchant,
    expenseDate: p.expenseDate || '',
    currency: p.currency,
    amount: p.amount,
    vatAmount: p.vatAmount,
    vatRate: p.vatRate,
    vatNumber: p.vatNumber,
    typeKey: p.typeKey,
    region: p.region,
    nominalCode: p.nominalCode,
    nominalLabel: p.nominalLabel,
    description: p.description,
    extras: p.extras,
    found: {
      expenseDate: !!p.expenseDate,
      amount: p.amountFound,
      currency: p.currencyFound,
      merchant: !!p.merchant,
      typeKey: p.typeScore >= 2,
      region: false, // inferred from currency only
      nominalCode: !!p.nominalCode,
      description: !!p.merchant,
    },
  });
}

function setStatus(msg) { statusEl.textContent = msg; }

// ---------- duplicates ----------
const claimedLog = () => JSON.parse(localStorage.getItem(CLAIMED_KEY) || '[]');

function checkDuplicates() {
  const log = claimedLog();
  for (const line of state.lines) {
    line.duplicateOf = null;
    if (!line.hash && line.amount == null) continue;
    const prior = log.find((r) => (line.hash && r.hash === line.hash)
      || (r.date && r.date === line.expenseDate && Number(r.amount) === Number(line.amount) && r.merchant === line.merchant));
    if (prior) { line.duplicateOf = `marked as claimed on ${prior.claimedOn}`; continue; }
    const twin = state.lines.find((o) => o !== line && o.id < line.id && o.hash && o.hash === line.hash);
    if (twin) line.duplicateOf = `same file as line ${state.lines.indexOf(twin) + 1}`;
  }
}

// ---------- rendering ----------
const linesEl = $('#lines');

function render() {
  if (!state.lines.length) {
    linesEl.innerHTML = '<p class="empty">No lines yet.</p>';
  } else {
    linesEl.innerHTML = '';
    state.lines.forEach((line, i) => linesEl.appendChild(renderLine(line, i)));
  }
  renderTotals();
  renderSheetIfOpen();
}

function field(line, key, label, inner, { wide = false } = {}) {
  const guess = line.status === 'ready' && line.found && line.found[key] === false;
  return `<label class="${wide ? 'wide ' : ''}${guess ? 'guess' : ''}" title="${guess ? 'Guessed or not found on the receipt: please check' : ''}">${esc(label)}${inner}</label>`;
}

function typeOptions(selected) {
  return Object.entries(EXPENSE_TYPES)
    .map(([k, t]) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${esc(t.label)}</option>`).join('');
}

function extraInput(key, value) {
  if (key === 'taxiReason') {
    return `<select data-extra="${key}"><option value="">Choose…</option>${TAXI_REASONS.map((r) => `<option ${r === value ? 'selected' : ''}>${r}</option>`).join('')}</select>`;
  }
  if (key === 'conference') {
    return `<select data-extra="${key}"><option value="">Choose…</option><option ${value === 'Y' ? 'selected' : ''}>Y</option><option ${value === 'N' ? 'selected' : ''}>N</option></select>`;
  }
  if (key === 'mileageMode') {
    return `<select data-extra="${key}"><option value="">Choose…</option>${['BICYCLE', 'CAR', 'MOTOR'].map((m) => `<option ${m === value ? 'selected' : ''}>${m}</option>`).join('')}</select>`;
  }
  const type = ['checkIn', 'checkOut'].includes(key) ? 'date' : 'text';
  return `<input type="${type}" data-extra="${key}" value="${esc(value)}">`;
}

function renderLine(line, i) {
  const el = document.createElement('article');
  el.className = `line${line.status === 'reading' ? ' busy' : ''}`;
  el.dataset.id = line.id;
  const type = EXPENSE_TYPES[line.typeKey];

  const thumb = line.previewUrl
    ? `<img src="${esc(line.previewUrl)}" alt="Receipt ${i + 1}">`
    : `<div class="noreceipt">${line.status === 'reading' ? 'Reading…' : type.noReceipt ? 'No receipt needed' : 'No receipt'}</div>`;
  const meta = line.fileName
    ? `<div class="meta">${esc(line.fileName)}${line.method ? `<br>${esc(line.method)}${line.confidence != null && line.method !== 'PDF text layer' ? `, confidence ${line.confidence}%` : ''}` : ''}</div>`
    : '';

  if (line.status === 'reading') {
    el.innerHTML = `<div class="thumb">${thumb}${meta}</div><div><div class="line-head"><h3>Line ${i + 1}</h3></div><p class="hint">Reading the receipt…</p></div>`;
    return el;
  }
  if (line.status === 'error') {
    el.innerHTML = `<div class="thumb">${thumb}${meta}</div><div><div class="line-head"><h3>Line ${i + 1}</h3><button class="small danger" data-act="remove">Remove</button></div>
      <p class="dup">Could not read this file: ${esc(line.error)}</p></div>`;
    bindLine(el, line);
    return el;
  }

  const extras = type.extras.map((k) => {
    const must = (type.claimantMust || []).includes(k);
    return `<label>${esc(FIELD_LABELS[k] || k)}${must ? ' <em>(you must add)</em>' : ''}${extraInput(k, line.extras[k] || '')}</label>`;
  }).join('');

  const todo = outstanding(line);
  el.innerHTML = `
    <div class="thumb">${thumb}${meta}</div>
    <div>
      <div class="line-head">
        <h3>Line ${i + 1}${line.merchant ? `: ${esc(line.merchant)}` : ''}</h3>
        <button class="small danger" data-act="remove">Remove</button>
      </div>
      ${line.duplicateOf ? `<div class="dup">Possible duplicate: ${esc(line.duplicateOf)}. The declaration covers items claimed before (p. 4).</div>` : ''}
      <div class="fields">
        ${field(line, 'typeKey', 'Expense type', `<select data-k="typeKey">${typeOptions(line.typeKey)}</select>`, { wide: true })}
        ${field(line, 'expenseDate', 'Expense Date*', `<input type="date" data-k="expenseDate" value="${esc(line.expenseDate)}">`)}
        ${field(line, 'region', 'Home / Overseas', `<select data-k="region"><option value="home" ${line.region === 'home' ? 'selected' : ''}>Home</option><option value="overseas" ${line.region === 'overseas' ? 'selected' : ''}>Overseas</option></select>`)}
        ${field(line, 'description', 'Description*', `<input type="text" maxlength="60" data-k="description" value="${esc(line.description)}">`, { wide: true })}
        ${field(line, 'nominalCode', `Nominal Code*${line.nominalLabel ? ` (${esc(line.nominalLabel)})` : ''}`, `<input type="text" data-k="nominalCode" value="${esc(line.nominalCode)}" placeholder="pick in oneFinance">`)}
        ${field(line, 'currency', 'Currency Code*', `<input type="text" maxlength="3" data-k="currency" value="${esc(line.currency)}">`)}
        ${field(line, 'amount', 'Request Total*', `<input type="number" step="0.01" min="0" data-k="amount" value="${line.amount ?? ''}">`)}
        ${field(line, 'vatAmount', 'VAT on receipt', `<input type="number" step="0.01" min="0" data-k="vatAmount" value="${line.vatAmount ?? ''}">`)}
        ${field(line, 'merchant', 'Merchant', `<input type="text" data-k="merchant" value="${esc(line.merchant)}">`)}
        <label class="wide">Optional Notes<input type="text" data-k="notes" value="${esc(line.notes)}"></label>
      </div>
      ${extras ? `<div class="sub-h">${esc(type.label)} fields (pp. ${esc(type.pages)})</div><div class="fields">${extras}</div>` : ''}
      <div class="todo-slot">${renderTodo(todo)}</div>
      ${line.rawText ? `<details class="raw"><summary>Text read from the receipt</summary>
        <textarea data-act="raw">${esc(line.rawText)}</textarea>
        <button class="small secondary" data-act="reparse">Re-read fields from this text</button></details>` : ''}
    </div>`;
  bindLine(el, line);
  return el;
}

function renderTodo(todo) {
  return todo.length
    ? `<div class="todo"><strong>Still to do</strong><ul>${todo.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`
    : '<div class="done">Ready to enter.</div>';
}

function bindLine(el, line) {
  el.querySelector('[data-act=remove]')?.addEventListener('click', () => {
    state.lines = state.lines.filter((l) => l !== line);
    checkDuplicates();
    render();
  });
  el.querySelector('.thumb img')?.addEventListener('click', () => {
    const dlg = $('#preview-dialog');
    dlg.querySelector('img').src = line.previewUrl;
    dlg.showModal();
  });
  el.querySelectorAll('[data-k]').forEach((input) => {
    const k = input.dataset.k;
    const evt = input.tagName === 'SELECT' ? 'change' : 'input';
    input.addEventListener(evt, () => {
      let v = input.value;
      if (k === 'amount' || k === 'vatAmount') v = v === '' ? null : Number(v);
      if (k === 'currency') v = v.toUpperCase();
      line[k] = v;
      if (line.found) line.found[k] = true; // the claimant has confirmed it
      input.closest('label')?.classList.remove('guess');
      if (k === 'typeKey' || k === 'region') {
        const n = proposeNominal(line.typeKey, line.region, `${line.merchant}\n${line.rawText}`);
        line.nominalCode = n ? n.code : '';
        line.nominalLabel = n ? n.label : '';
        render();
        return;
      }
      if (k === 'expenseDate' || k === 'amount' || k === 'merchant') checkDuplicates();
      refreshLine(el, line);
    });
  });
  el.querySelectorAll('[data-extra]').forEach((input) => {
    const evt = input.tagName === 'SELECT' ? 'change' : 'input';
    input.addEventListener(evt, () => {
      line.extras[input.dataset.extra] = input.value;
      if (['checkIn', 'checkOut'].includes(input.dataset.extra) && line.extras.checkIn && line.extras.checkOut) {
        const n = Math.round((Date.parse(line.extras.checkOut) - Date.parse(line.extras.checkIn)) / 86400000);
        line.extras.nights = n > 0 ? String(n) : '';
        const nightsInput = el.querySelector('[data-extra=nights]');
        if (nightsInput) nightsInput.value = line.extras.nights;
      }
      refreshLine(el, line);
    });
  });
  el.querySelector('[data-act=reparse]')?.addEventListener('click', () => {
    line.rawText = el.querySelector('[data-act=raw]').value;
    applyParse(line);
    checkDuplicates();
    render();
  });
}

function refreshLine(el, line) {
  el.querySelector('.todo-slot').innerHTML = renderTodo(outstanding(line));
  renderTotals();
  renderSheetIfOpen();
}

function renderTotals() {
  const ready = state.lines.filter((l) => l.status === 'ready');
  const t = totalsByCurrency(ready);
  const parts = Object.entries(t).map(([c, v]) => `${c} ${v.toFixed(2)}`);
  $('#totals').textContent = parts.length ? `${ready.length} line(s). Total: ${parts.join(' + ')}` : '';
}

// ---------- export ----------
const readyLines = () => state.lines.filter((l) => l.status === 'ready');
const stamp = () => new Date().toISOString().slice(0, 10);

function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function guardEmpty() {
  if (!readyLines().length) { setStatus('Add at least one receipt first.'); return true; }
  return false;
}

$('#dl-csv').addEventListener('click', () => {
  if (guardEmpty()) return;
  download(`onefinance-claim-lines-${stamp()}.csv`, new Blob([toCsv(state.header, readyLines())], { type: 'text/csv' }));
});
$('#dl-json').addEventListener('click', () => {
  if (guardEmpty()) return;
  download(`onefinance-claim-pack-${stamp()}.json`, new Blob([toJson(state.header, readyLines())], { type: 'application/json' }));
});
$('#dl-receipts').addEventListener('click', async () => {
  if (guardEmpty()) return;
  const lines = readyLines();
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].file) continue;
    download(receiptFileName(lines[i], i), lines[i].file);
    await new Promise((r) => setTimeout(r, 400)); // browsers throttle rapid downloads
  }
});
$('#mark-claimed').addEventListener('click', () => {
  if (guardEmpty()) return;
  const log = claimedLog();
  const today = stamp();
  for (const l of readyLines()) {
    log.push({ hash: l.hash, date: l.expenseDate, amount: l.amount, merchant: l.merchant, claimedOn: today });
  }
  localStorage.setItem(CLAIMED_KEY, JSON.stringify(log));
  setStatus(`Recorded ${readyLines().length} receipt(s) as claimed on this computer. They will be flagged if added again.`);
});

// Entry sheet: one table per line in oneFinance field order, with copy buttons.
const sheetEl = $('#sheet');
$('#show-sheet').addEventListener('click', () => {
  sheetEl.hidden = !sheetEl.hidden;
  $('#show-sheet').textContent = sheetEl.hidden ? 'Show entry sheet' : 'Hide entry sheet';
  renderSheetIfOpen();
});

function renderSheetIfOpen() {
  if (sheetEl.hidden) return;
  const lines = readyLines();
  if (!lines.length) { sheetEl.innerHTML = '<p class="empty">No lines yet.</p>'; return; }
  const order = ['Expense Type', 'Expense Date', 'Payment Method', 'Charged to Project Ledger', 'Description', 'Nominal Code',
    'Currency Code', 'Request Total', 'Notes', 'Have you attached Receipts?', 'Receipt file'];
  sheetEl.innerHTML = lines.map((l, i) => {
    const rec = lineRecord(state.header, l, i);
    const type = EXPENSE_TYPES[l.typeKey];
    const rows = order.map((k) => [k, rec[k]]);
    for (const k of type.extras) rows.push([FIELD_LABELS[k] || k, l.extras[k] || '']);
    if (rec['Still to do']) rows.push(['Still to do', rec['Still to do']]);
    return `<table><caption>Line ${i + 1}</caption>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td><td style="width:4rem">${v && k !== 'Still to do' ? `<button class="small secondary" data-copy="${esc(v)}">Copy</button>` : ''}</td></tr>`).join('')}</table>`;
  }).join('');
  sheetEl.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    await navigator.clipboard.writeText(b.dataset.copy);
    b.textContent = 'Copied';
    setTimeout(() => { b.textContent = 'Copy'; }, 1200);
  }));
}

render();
