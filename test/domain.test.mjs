import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscript, applyTranscript, sample, fixed, validateLot, calculateLocal, estimateMarket, demoData, groupRows } from '../public/domain.mjs';

test('both walkthrough transcripts resolve to the same four fields', () => {
  const expected = { crop: 'tomato', region: 'warangal', quantity: '500', quantityUnit: 'kg', offer: '18', offerUnit: 'kg', localCosts: '0' };
  assert.deepEqual(parseTranscript(sample.en), expected);
  assert.deepEqual(parseTranscript(sample.te), expected);
});

test('novel English input handles half a tonne, Indian grouping and quintal offer', () => {
  const lot = parseTranscript('Half a tonne of onions in Hyderabad. My trader quoted Rs. 2,350 per quintal.');
  assert.deepEqual(lot, { crop: 'onion', region: 'hyderabad', quantity: '0.5', quantityUnit: 't', offer: '2350', offerUnit: 'q', localCosts: '0' });
  assert.equal(calculateLocal(lot).net, 1175000);
  assert.equal(fixed('1,23,456.50', 2, 1000000), 12345650);
  assert.equal(fixed('7,88', 2, 1000000), null);
});

test('novel Telugu input handles Telugu digits, decimal and unit-before-offer', () => {
  const lot = parseTranscript('మదనపల్లెలో ౩.౫ క్వింటాళ్లు పచ్చి మిర్చి ఉంది. వ్యాపారి కిలోకు ౪౧.౨౫ రూపాయలు ఇస్తారు.');
  assert.deepEqual(lot, { crop: 'chilli', region: 'madanapalle', quantity: '3.5', quantityUnit: 'q', offer: '41.25', offerUnit: 'kg', localCosts: '0' });
  assert.equal(calculateLocal(lot).net, 1443750);
});

test('other Telugu word order and English offer without currency are recognized', () => {
  const te = parseTranscript('హైదరాబాద్‌లో ౩ క్వింటాళ్లు ఉల్లిపాయలు. ౨౯ రూపాయలు కిలోకి.');
  assert.equal(te.offer, '29');
  assert.equal(te.quantity, '3');
  const en = parseTranscript('Will sell 225 kilos of tomatoes in Madanapalli. Trader offered me 17.50 a kilo.');
  assert.equal(en.offer, '17.50');
  assert.equal(en.region, 'madanapalle');
});

test('ambiguous crop, location, quantity and offer stay unconfirmed', () => {
  const lot = parseTranscript('80 kg of tomato and 40 kg onions in Hyderabad or Warangal. ₹15/kg and ₹17/kg.');
  for (const field of ['crop', 'region', 'quantity', 'offer']) assert.equal(lot[field], '', field);
  assert.equal(parseTranscript('100–200 kg of tomatoes. ₹18–20 per kg.').quantity, '');
  assert.equal(parseTranscript('Tomato ₹15/kg.').quantity, '');
  assert.equal(parseTranscript('Tomato, I spent ₹500 on transport.').offer, '');
  assert.equal(parseTranscript('I have 80 kg of mangoes in Guntur.').crop, '');
});

test('reopening a transcript keeps manual corrections and only applies newly described details', () => {
  const previous = parseTranscript(sample.en);
  const corrected = { ...previous, crop: 'onion', quantity: '600', localCosts: '85' };
  assert.deepEqual(applyTranscript(corrected, previous, parseTranscript(sample.en)), corrected);

  const revised = parseTranscript('I have 500 kilos of tomatoes in Warangal. A local trader offered ₹1900 per quintal.');
  assert.deepEqual(applyTranscript(corrected, previous, revised), { ...corrected, offer: '1900', offerUnit: 'q' });
  const partial = parseTranscript('In Warangal. A local trader offered ₹18 per kg.');
  assert.deepEqual(applyTranscript(corrected, previous, partial), corrected);
});

test('validation enforces positive quantities and prices, meaningful precision and bounds', () => {
  const lot = parseTranscript(sample.en);
  assert.equal(Object.values(validateLot(lot)).some(Boolean), false);
  for (const quantity of ['0', '-2', '0.0004', '1000001', 'Infinity']) assert.equal(validateLot({ ...lot, quantity }).quantity, true);
  assert.equal(validateLot({ ...lot, quantityUnit: '__proto__' }).quantity, true);
  assert.equal(validateLot({ ...lot, offer: '1e3' }).offer, true);
  assert.equal(validateLot({ ...lot, localCosts: '' }).localCosts, true);
});

test('demo math, cost revision and offer revision yield explicit differences', () => {
  const lot = parseTranscript(sample.en);
  const local = calculateLocal(lot);
  const row = demoData(lot.region, lot.crop).rows[0];
  assert.deepEqual(local, { grams: 500000, gross: 900000, cost: 0, net: 900000 });
  assert.deepEqual(estimateMarket(row, local.grams, '700', '200', local.net), { gross: 1200000, travelCost: 70000, sellingCost: 20000, net: 1110000, difference: 210000 });
  assert.equal(estimateMarket(row, local.grams, '1800', '200', local.net).difference, 100000);
  const newOffer = calculateLocal({ ...lot, offer: '24', localCosts: '100' });
  assert.equal(estimateMarket(row, newOffer.grams, '700', '200', newOffer.net).difference, -80000);
  assert.equal(estimateMarket(row, local.grams, '', '0', local.net).net, null);
  assert.equal(estimateMarket(row, local.grams, '20000', '0', local.net).net, -800000);
});

test('conversion rounds half a paise once and expresses loss without clipping', () => {
  const lot = { ...parseTranscript(sample.en), quantity: '0.5', offer: '0.01', localCosts: '12.00' };
  assert.deepEqual(calculateLocal(lot), { grams: 500, gross: 1, cost: 1200, net: -1199 });
  assert.equal(estimateMarket({ paisePerQuintal: 100 }, 500, '0', '0', 0).gross, 1);
});

test('market groups keep grade, variety and report date aligned', () => {
  const [base] = demoData('warangal', 'tomato').rows;
  const inputs = [base, { ...base, date: '2026-11-16', market: 'Later' }, { ...base, date: '2026-11-16', market: 'Other market' },
    { ...base, date: '2026-11-16', grade: 'Non-FAQ' }, { ...base, date: '2026-11-16', variety: 'Hybrid' }];
  const groups = groupRows(inputs);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].rows.length, 2);
  assert.equal(groups[0].date, '2026-11-16');
  assert.deepEqual(groups[0].rows.map(row => row.market), ['Later', 'Other market']);
});
