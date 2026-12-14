// Builds the "claim pack": the reviewed lines in the order and with the field
// names of the oneFinance expense line, ready to type in or keep as a record.
// No DOM here, so it can be tested in Node.

import { EXPENSE_TYPES, FIELD_LABELS } from './expenseTypes.js';

/** Charged to Project Ledger? follows the ledger code the claimant chose for the header (guide p. 12). */
export const projectLedgerFlag = (header) => (header.ledger === 'PJ' ? 'Y' : 'N');

/** Safe receipt file name: 2026-11-12_LNER_86.40.jpg */
export function receiptFileName(line, index) {
  const ext = (line.fileName || '').match(/\.[a-z0-9]{2,5}$/i)?.[0] || '';
  const merchant = (line.merchant || 'receipt').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 30);
  const amt = line.amount != null ? Number(line.amount).toFixed(2) : 'nil';
  return `${String(index + 1).padStart(2, '0')}_${line.expenseDate || 'nodate'}_${merchant}_${amt}${ext}`;
}

/** Items the claimant still has to supply or confirm before the line is complete. */
export function outstanding(line) {
  const type = EXPENSE_TYPES[line.typeKey];
  const todo = [];
  if (!line.expenseDate) todo.push('Expense Date');
  if (line.amount == null || line.amount === '' || Number.isNaN(Number(line.amount))) todo.push('Request Total');
  if (!line.nominalCode) todo.push('Nominal Code (pick from the oneFinance drop-down)');
  if (!line.description) todo.push('Description');
  for (const f of type.claimantMust || []) {
    if (f === 'nominalCode') continue;
    if (!line.extras?.[f]) todo.push(FIELD_LABELS[f]);
  }
  if (line.currency && line.currency !== 'GBP') {
    todo.push('Check exchange rate in oneFinance; a non-default rate needs evidence (p. 20)');
  }
  if (!type.noReceipt && !line.fileName) todo.push('Receipt attachment, or a reason for no receipt (p. 14)');
  return todo;
}

const COLUMNS = [
  'Line', 'Expense Type', 'Expense Date', 'Description', 'Payment Method', 'Charged to Project Ledger',
  'Home/Overseas', 'Nominal Code', 'Currency Code', 'Request Total', 'VAT shown on receipt',
  'Have you attached Receipts?', 'Receipt file', 'Merchant', 'Extra fields', 'Notes', 'Still to do',
];

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function lineRecord(header, line, index) {
  const type = EXPENSE_TYPES[line.typeKey];
  const extras = Object.entries(line.extras || {})
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `${FIELD_LABELS[k] || k}: ${v}`)
    .join('; ');
  return {
    Line: index + 1,
    'Expense Type': type.label,
    'Expense Date': line.expenseDate || '',
    Description: line.description || '',
    'Payment Method': 'Pay Employee',
    'Charged to Project Ledger': projectLedgerFlag(header),
    'Home/Overseas': line.region === 'overseas' ? 'Overseas' : 'Home',
    'Nominal Code': line.nominalCode || '',
    'Currency Code': line.currency || 'GBP',
    'Request Total': line.amount != null && line.amount !== '' ? Number(line.amount).toFixed(2) : '',
    'VAT shown on receipt': line.vatAmount != null && line.vatAmount !== '' ? Number(line.vatAmount).toFixed(2) : '',
    'Have you attached Receipts?': type.noReceipt ? 'N/A' : line.fileName ? 'Yes' : 'No',
    'Receipt file': line.fileName ? receiptFileName(line, index) : '',
    Merchant: line.merchant || '',
    'Extra fields': extras,
    Notes: line.notes || '',
    'Still to do': outstanding(line).join('; '),
  };
}

export function toCsv(header, lines) {
  const rows = [COLUMNS.join(',')];
  lines.forEach((line, i) => {
    const rec = lineRecord(header, line, i);
    rows.push(COLUMNS.map((c) => csvCell(rec[c])).join(','));
  });
  return `${rows.join('\r\n')}\r\n`;
}

export function toJson(header, lines) {
  return JSON.stringify(
    {
      generated: new Date().toISOString(),
      source: 'LSE Finance, Making an Expense Claim – Full Guide (3 Dec 2019)',
      header: {
        description: header.description || '',
        reason: header.description || '',
        ledger: header.ledger,
        note: 'Cost centre, ledger code and declaration are entered by the claimant in oneFinance.',
      },
      lines: lines.map((l, i) => lineRecord(header, l, i)),
      totalsByCurrency: totalsByCurrency(lines),
    },
    null,
    2,
  );
}

export function totalsByCurrency(lines) {
  const totals = {};
  for (const l of lines) {
    const v = Number(l.amount);
    if (!Number.isFinite(v)) continue;
    const c = l.currency || 'GBP';
    totals[c] = Math.round(((totals[c] || 0) + v) * 100) / 100;
  }
  return totals;
}
