// Turns raw receipt text (from OCR or a PDF text layer) into proposed
// oneFinance expense-line fields. Pure functions, no DOM, so it can be unit
// tested in Node. Every value is a proposal for the claimant to review.

import { EXPENSE_TYPES, proposeNominal } from './expenseTypes.js';

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const CURRENCY_SYMBOLS = [
  ['£', 'GBP'], ['€', 'EUR'], ['US$', 'USD'], ['$', 'USD'], ['¥', 'JPY'], ['₹', 'INR'], ['CHF', 'CHF'],
];
const CURRENCY_CODES = ['GBP', 'EUR', 'USD', 'CHF', 'JPY', 'CNY', 'AUD', 'CAD', 'SEK', 'NOK', 'DKK', 'INR', 'HKD', 'SGD', 'NZD', 'ZAR', 'PLN', 'CZK'];

// Amount like 1,234.56 or 1.234,56 or 12.50 or 12,50
const AMOUNT_RE = /(?:£|€|\$|¥|₹)?\s?(\d{1,3}(?:[,.\s]\d{3})*(?:[.,]\d{2})|\d+[.,]\d{2})(?!\d)/g;

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

function validDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function fullYear(y) {
  y = Number(y);
  if (y < 100) y += 2000;
  return y;
}

/** Parse a money string, handling both 1,234.56 and 1.234,56 styles. */
export function parseAmount(raw) {
  if (raw == null) return null;
  let s = String(raw).replace(/[^\d.,]/g, '');
  if (!s) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const decPos = Math.max(lastDot, lastComma);
  if (decPos >= 0 && s.length - decPos - 1 === 2) {
    const intPart = s.slice(0, decPos).replace(/[.,]/g, '');
    s = `${intPart}.${s.slice(decPos + 1)}`;
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** All amounts on one line of text, in order. */
export function amountsIn(line) {
  const out = [];
  for (const m of line.matchAll(AMOUNT_RE)) {
    const v = parseAmount(m[1]);
    if (v != null) out.push(v);
  }
  return out;
}

/** Find every date in the text, returned as ISO strings with their line index. UK day-first. */
export function findDates(text) {
  const lines = text.split(/\r?\n/);
  const found = [];
  const monthNames = 'jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec';
  lines.forEach((line, idx) => {
    const l = line.toLowerCase();
    // 2024-03-15
    for (const m of l.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (validDate(y, mo, d)) found.push({ iso: iso(y, mo, d), line: idx });
    }
    // 15/03/2024, 15-03-24, 15.03.2024 (day first, as on UK receipts)
    for (const m of l.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/g)) {
      let d = Number(m[1]);
      let mo = Number(m[2]);
      const y = fullYear(m[3]);
      if (mo > 12 && d <= 12) [d, mo] = [mo, d]; // clearly US style
      if (y >= 2000 && y <= 2100 && validDate(y, mo, d)) found.push({ iso: iso(y, mo, d), line: idx });
    }
    // 15 Mar 2024, 15th March 24, 15-Mar-2024
    const re1 = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-/.]*(${monthNames})[a-z]*\\.?[\\s\\-/.,]*(\\d{4}|\\d{2})\\b`, 'g');
    for (const m of l.matchAll(re1)) {
      const d = Number(m[1]);
      const mo = MONTHS[m[2]];
      const y = fullYear(m[3]);
      if (validDate(y, mo, d)) found.push({ iso: iso(y, mo, d), line: idx });
    }
    // March 15, 2024
    const re2 = new RegExp(`\\b(${monthNames})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'g');
    for (const m of l.matchAll(re2)) {
      const mo = MONTHS[m[1]];
      const d = Number(m[2]);
      const y = Number(m[3]);
      if (validDate(y, mo, d)) found.push({ iso: iso(y, mo, d), line: idx });
    }
  });
  return found;
}

/** Pick the transaction date: prefer a line labelled as a date, else the first date found. */
export function extractDate(text) {
  const dates = findDates(text);
  if (!dates.length) return null;
  const lines = text.split(/\r?\n/);
  const labelled = dates.find((d) => /\b(date|dated|issued|transaction|purchase)\b/i.test(lines[d.line]));
  return (labelled || dates[0]).iso;
}

export function extractCurrency(text) {
  const upper = text.toUpperCase();
  const codeCounts = {};
  for (const c of CURRENCY_CODES) {
    const n = (upper.match(new RegExp(`\\b${c}\\b`, 'g')) || []).length;
    if (n) codeCounts[c] = n;
  }
  const symbolCounts = {};
  for (const [sym, code] of CURRENCY_SYMBOLS) {
    // Count "$" only when not part of "US$" (handled separately).
    let n;
    if (sym === '$') n = (text.match(/(?<!US)\$/g) || []).length;
    else n = text.split(sym).length - 1;
    if (n) symbolCounts[code] = (symbolCounts[code] || 0) + n;
  }
  const merged = { ...codeCounts };
  for (const [k, v] of Object.entries(symbolCounts)) merged[k] = (merged[k] || 0) + v;
  const best = Object.entries(merged).sort((a, b) => b[1] - a[1])[0];
  if (best) return { value: best[0], found: true };
  return { value: 'GBP', found: false };
}

const TOTAL_LABEL = /\b(grand\s*total|total\s*(?:to\s*pay|due|paid|amount|gbp|eur|usd|incl\.?\s*vat|inc\.?\s*vat)?|amount\s*(?:due|paid|charged)|balance\s*(?:due|paid)?|to\s*pay|you\s*paid|total\s*charged|card\s*payment|charged\s*to\s*card|fare\s*total|price\s*paid)\b/i;
const NOT_TOTAL = /\b(sub\s*-?\s*total|vat\s*total|total\s*vat|total\s*tax|tax\s*total|net\s*total|total\s*net|total\s*items|items?\s*total|total\s*savings|change\s*due|tip\s*guide|no\.?\s*of\s*items)\b/i;

/** Find the amount actually paid. Returns { value, found, line }. */
export function extractTotal(text) {
  const lines = text.split(/\r?\n/);
  const candidates = [];
  lines.forEach((line, idx) => {
    if (TOTAL_LABEL.test(line) && !NOT_TOTAL.test(line)) {
      let amts = amountsIn(line);
      // Label on one line, amount on the next (common in OCR of two-column layouts)
      if (!amts.length && lines[idx + 1]) amts = amountsIn(lines[idx + 1]);
      amts = amts.filter((v) => v > 0); // "Balance due 0.00" after payment
      if (amts.length) {
        const strong = /grand|to\s*pay|due|paid|charged/i.test(line);
        candidates.push({ value: amts[amts.length - 1], line: idx, strong });
      }
    }
  });
  if (candidates.length) {
    // Prefer strong labels ("amount due", "grand total"), then the largest, then the last.
    const pool = candidates.some((c) => c.strong) ? candidates.filter((c) => c.strong) : candidates;
    const best = pool.reduce((a, b) => (b.value >= a.value ? b : a));
    return { value: best.value, found: true, line: best.line };
  }
  // Fallback: largest amount on the receipt, ignoring lines that look like phone/VAT numbers.
  let max = null;
  lines.forEach((line, idx) => {
    if (/\b(vat\s*(reg|no|number)|tel|phone|card\s*no|auth|terminal|mid|tid)\b/i.test(line)) return;
    for (const v of amountsIn(line)) if (max == null || v > max.value) max = { value: v, line: idx };
  });
  return max ? { value: max.value, found: false, line: max.line } : { value: null, found: false };
}

/** VAT amount charged, and whether a VAT registration number appears. */
export function extractVat(text) {
  const lines = text.split(/\r?\n/);
  const isReg = (l) => /\b(reg|registration|no\.?|number)\b/i.test(l);
  const isOtherTax = (l) => /\b(city|tourist|local|airport|departure)\s*tax|taxes\s*(and|&)\s*(charges|fees)/i.test(l);
  const vatLines = lines.filter((l) => /\b(vat|mwst|tva|iva)\b/i.test(l) && !isReg(l));
  const taxLines = lines.filter((l) => /\btax\b/i.test(l) && !isReg(l) && !isOtherTax(l));
  let amount = null;
  let rate = null;
  for (const line of [...vatLines, ...taxLines]) {
    const r = line.match(/(\d{1,2}(?:\.\d+)?)\s?%/);
    if (r && rate == null) rate = Number(r[1]);
    const amts = amountsIn(line.replace(/\d{1,2}(?:\.\d+)?\s?%/g, ''));
    if (amts.length && amount == null) amount = amts[amts.length - 1];
    if (amount != null) break;
  }
  const regMatch = text.match(/\bvat\s*(?:reg(?:istration)?\.?\s*)?(?:no\.?|number|#)?\s*:?\s*((?:GB)?\s?\d{3}\s?\d{4}\s?\d{2})\b/i);
  return { amount, rate, vatNumber: regMatch ? regMatch[1].replace(/\s/g, '') : null };
}

const NOISE_LINE = /^(receipt|tax\s*invoice|invoice|vat\s*receipt|customer\s*copy|merchant\s*copy|welcome|thank\s*you|order|booking|e-?ticket|sales?\s*receipt)\b/i;

/** Guess the merchant: first meaningful line near the top of the receipt. */
export function extractMerchant(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 8)) {
    const letters = (line.match(/[a-z]/gi) || []).length;
    if (letters < 3) continue;
    if (letters / line.length < 0.5) continue;
    if (NOISE_LINE.test(line)) continue;
    if (/\b(tel|phone|www\.|http|vat|date|street|road|st\.|rd\.|london\s+[a-z]{1,2}\d)/i.test(line)) continue;
    if (findDates(line).length) continue;
    return line.replace(/[^\w&'.,\- ]/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, 60);
  }
  return '';
}

function keywordScore(lower, keywords) {
  let score = 0;
  for (const k of keywords) {
    const re = new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`, 'i');
    if (re.test(lower)) score += k.includes(' ') ? 2 : 1;
  }
  return score;
}

/** Score each expense type by keyword hits. Returns { key, score, alternatives }. */
export function classify(text, merchant = '') {
  const lower = `${merchant}\n${merchant}\n${text}`.toLowerCase(); // merchant weighted double
  const scores = Object.entries(EXPENSE_TYPES)
    .map(([key, t]) => ({ key, score: keywordScore(lower, t.keywords || []) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scores.length) return { key: 'GENERAL', score: 0, alternatives: [] };
  return { key: scores[0].key, score: scores[0].score, alternatives: scores.slice(1, 3).map((s) => s.key) };
}

/** Very light route extraction for travel receipts: "London to Newcastle", "From: X  To: Y". */
export function extractRoute(text) {
  const grab = (labels) => {
    const m = text.match(new RegExp(`(?:^|\\n)\\s*(?:${labels})\\s*:\\s*([^\\n]{2,50})`, 'i'));
    return m ? m[1].trim() : '';
  };
  const from = grab('from|origin|depart(?:ure|ing)?\\s*(?:from)?|pick-?\\s?up');
  const to = grab('to|destination|arriv(?:al|ing)?\\s*(?:at)?|drop-?\\s?off');
  if (from && to) return { from, to };
  const arrow = text.match(/\b([A-Z][A-Za-z'.\- ]{2,30}?)\s*(?:→|->|>|\bto\b)\s*([A-Z][A-Za-z'.\- ]{2,30})/);
  if (arrow) return { from: arrow[1].trim(), to: arrow[2].trim().split(/\s{2,}/)[0] };
  return { from: '', to: '' };
}

function extractTravelClass(text) {
  if (/\bfirst\s*class\b|\b1st\s*class\b/i.test(text)) return 'FIRST';
  if (/\bpremium\s*economy\b/i.test(text)) return 'PREMECON';
  if (/\bbusiness\s*class\b/i.test(text)) return 'BUSINESS';
  if (/\beconomy\b/i.test(text)) return 'ECONOMY';
  if (/\bstandard\b|\bstd\b/i.test(text)) return 'STD';
  return '';
}

function extractMode(text) {
  const l = text.toLowerCase();
  if (/\b(rail|train|lner|avanti|gwr|eurostar|railcard)\b/.test(l)) return 'TRAIN';
  if (/\b(tube|underground|tfl|oyster)\b/.test(l)) return 'TUBE';
  if (/\b(bus|coach|megabus|national express)\b/.test(l)) return 'BUS';
  if (/\bferry\b/.test(l)) return 'FERRY';
  return '';
}

function dayDiff(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/**
 * Build a proposed expense line from receipt text.
 * `region` is 'home' or 'overseas'; if omitted it is inferred from currency.
 */
export function parseReceipt(text, opts = {}) {
  const clean = (text || '').replace(/ /g, ' ');
  const merchant = extractMerchant(clean);
  const date = extractDate(clean);
  const currency = extractCurrency(clean);
  const total = extractTotal(clean);
  const vat = extractVat(clean);
  const cls = classify(clean, merchant);
  const region = opts.region || (currency.value === 'GBP' ? 'home' : 'overseas');
  const nominal = proposeNominal(cls.key, region, `${merchant}\n${clean}`);
  const type = EXPENSE_TYPES[cls.key];

  const extras = {};
  if (type.extras.includes('from') || type.extras.includes('fromCity')) {
    const r = extractRoute(clean);
    if (type.extras.includes('fromCity')) {
      extras.fromCity = r.from;
      extras.toCity = r.to;
    } else {
      extras.from = r.from;
      extras.to = r.to;
    }
  }
  if (type.extras.includes('classOfTravel')) extras.classOfTravel = extractTravelClass(clean);
  if (type.extras.includes('modeOfTravel')) extras.modeOfTravel = extractMode(clean);
  if (cls.key === 'ACCOMMODATION') {
    const dates = [...new Set(findDates(clean).map((d) => d.iso))].sort();
    if (dates.length >= 2) {
      extras.checkIn = dates[0];
      extras.checkOut = dates[dates.length - 1];
      extras.nights = String(dayDiff(extras.checkIn, extras.checkOut));
    }
  }

  const describe = () => {
    const route = extras.from && extras.to ? `${extras.from} to ${extras.to}` : '';
    const routeCity = extras.fromCity && extras.toCity ? `${extras.fromCity} to ${extras.toCity}` : '';
    switch (cls.key) {
      case 'PUBLIC_TRANSPORT': return route ? `${extras.modeOfTravel === 'TRAIN' ? 'Train' : 'Travel'} ${route}` : `Travel – ${merchant}`;
      case 'AIRFARE': return routeCity ? `Flight ${routeCity}` : `Flight – ${merchant}`;
      case 'TAXI': return route ? `Taxi ${route}` : `Taxi – ${merchant}`;
      case 'ACCOMMODATION': return extras.nights ? `${merchant} – ${extras.nights} night(s)` : `Accommodation – ${merchant}`;
      case 'SUBSISTENCE': return `Meal – ${merchant}`;
      default: return merchant || type.label;
    }
  };

  return {
    merchant,
    expenseDate: date,
    currency: currency.value,
    currencyFound: currency.found,
    amount: total.value,
    amountFound: total.found,
    vatAmount: vat.amount,
    vatRate: vat.rate,
    vatNumber: vat.vatNumber,
    typeKey: cls.key,
    typeScore: cls.score,
    typeAlternatives: cls.alternatives,
    region,
    nominalCode: nominal ? nominal.code : '',
    nominalLabel: nominal ? nominal.label : '',
    description: describe().slice(0, 60),
    extras,
  };
}
