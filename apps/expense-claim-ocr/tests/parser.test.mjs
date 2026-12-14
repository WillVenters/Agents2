// Run with: node --test apps/expense-claim-ocr/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAmount, extractDate, extractTotal, extractCurrency, extractVat, classify, parseReceipt,
} from '../js/parser.js';
import { proposeNominal } from '../js/expenseTypes.js';
import { toCsv } from '../js/claimPack.js';
import { SAMPLES } from './samples.mjs';

test('parseAmount handles UK and continental formats', () => {
  assert.equal(parseAmount('1,234.56'), 1234.56);
  assert.equal(parseAmount('1.234,56'), 1234.56);
  assert.equal(parseAmount('£8.85'), 8.85);
  assert.equal(parseAmount('299,25'), 299.25);
  assert.equal(parseAmount('42'), 42);
});

test('dates are read day-first and in several formats', () => {
  assert.equal(extractDate('Date: 12/11/2026'), '2026-11-12');
  assert.equal(extractDate('15 Oct 2026 12:41'), '2026-10-15');
  assert.equal(extractDate('March 4, 2026'), '2026-03-04');
  assert.equal(extractDate('2026-05-14'), '2026-05-14');
  assert.equal(extractDate('03.09.26'), '2026-09-03');
  assert.equal(extractDate('no date here'), null);
});

test('total prefers labelled totals over subtotal, VAT and zero balance', () => {
  assert.equal(extractTotal(SAMPLES.meal).value, 8.85);
  assert.equal(extractTotal(SAMPLES.hotel).value, 299.25);
  assert.equal(extractTotal(SAMPLES.flight).value, 138.48);
  assert.equal(extractTotal('Subtotal 10.00\nVAT 2.00\nAmount due\n12.00').value, 12);
});

test('currency comes from symbols or ISO codes, GBP by default', () => {
  assert.equal(extractCurrency(SAMPLES.hotel).value, 'EUR');
  assert.equal(extractCurrency('Total $12.00').value, 'USD');
  assert.deepEqual(extractCurrency('Total 12.00'), { value: 'GBP', found: false });
});

test('VAT amount ignores VAT registration numbers and city tax', () => {
  const meal = extractVat(SAMPLES.meal);
  assert.equal(meal.amount, 0.73);
  assert.equal(meal.rate, 20);
  assert.equal(meal.vatNumber, 'GB123456789');
  assert.equal(extractVat(SAMPLES.hotel).amount, 18.64);
});

test('receipts are classified to the guide expense types', () => {
  assert.equal(classify(SAMPLES.train, 'LNER').key, 'PUBLIC_TRANSPORT');
  assert.equal(classify(SAMPLES.meal, 'PRET A MANGER').key, 'SUBSISTENCE');
  assert.equal(classify(SAMPLES.hotel, 'Hotel Ibis').key, 'ACCOMMODATION');
  assert.equal(classify(SAMPLES.taxi, 'Uber').key, 'TAXI');
  assert.equal(classify(SAMPLES.flight, 'easyJet').key, 'AIRFARE');
  assert.equal(classify('Some barcode and a table', '').key, 'GENERAL');
});

test('nominal codes follow the guide, and are blank where the guide shows none', () => {
  assert.equal(proposeNominal('PUBLIC_TRANSPORT', 'home').code, '33017');
  assert.equal(proposeNominal('PUBLIC_TRANSPORT', 'overseas').code, '33018');
  assert.equal(proposeNominal('TRAVEL_OTHER', 'home', 'NCP car park').code, '33013');
  assert.equal(proposeNominal('TRAVEL_OTHER', 'overseas', 'unleaded petrol').code, '33008');
  assert.equal(proposeNominal('GENERAL', 'home', 'Waterstones ISBN').code, '36501');
  assert.equal(proposeNominal('TAXI', 'home'), null);
});

test('parseReceipt builds a full line proposal', () => {
  const train = parseReceipt(SAMPLES.train);
  assert.equal(train.expenseDate, '2026-11-12');
  assert.equal(train.amount, 86.4);
  assert.equal(train.nominalCode, '33017');
  assert.equal(train.extras.from, 'London Kings Cross');
  assert.equal(train.extras.to, 'Newcastle');
  assert.equal(train.extras.modeOfTravel, 'TRAIN');
  assert.equal(train.extras.classOfTravel, 'STD');

  const hotel = parseReceipt(SAMPLES.hotel);
  assert.equal(hotel.region, 'overseas');
  assert.equal(hotel.extras.nights, '3');

  const taxi = parseReceipt(SAMPLES.taxi);
  assert.equal(taxi.description, 'Taxi Euston Station to Houghton Street');
});

test('CSV export quotes fields and sets the project-ledger flag from the header', () => {
  const line = { ...parseReceipt(SAMPLES.meal), id: 'x', fileName: 'pret.jpg', notes: 'Lunch, "working"' };
  const csv = toCsv({ description: 'Trip', ledger: 'PJ' }, [line]);
  const [head, row] = csv.trim().split('\r\n');
  assert.match(head, /^Line,Expense Type,Expense Date/);
  assert.match(row, /"Lunch, ""working"""/);
  assert.match(row, /,Y,/); // Charged to Project Ledger
});
