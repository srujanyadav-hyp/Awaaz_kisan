import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscript, applyTranscript, sample, fixed, validateLot, calculateLocal, estimateMarket, demoData, groupRows, discoveryGroups, interpretUpdate, interpretTranscript, lotGrams, indiaDate } from '../public/domain.mjs';

test('both walkthrough transcripts resolve to the same four fields', () => {
  const expected = { crop: 'tomato', region: 'madanapalle', quantity: '500', quantityUnit: 'kg', offer: '8', offerUnit: 'kg', localCosts: '' };
  assert.deepEqual(parseTranscript(sample.en), expected);
  assert.deepEqual(parseTranscript(sample.te), expected);
});

test('novel English input handles half a tonne, Indian grouping and quintal offer', () => {
  const lot = parseTranscript('Half a tonne of onions in Hyderabad. My trader quoted Rs. 2,350 per quintal.');
  assert.deepEqual(lot, { crop: 'onion', region: 'hyderabad', quantity: '0.5', quantityUnit: 't', offer: '2350', offerUnit: 'q', localCosts: '' });
  assert.equal(calculateLocal({ ...lot, localCosts: '0' }).net, 1175000);
  assert.equal(fixed('1,23,456.50', 2, 1000000), 12345650);
  assert.equal(fixed('7,88', 2, 1000000), null);
});

test('novel Telugu input handles Telugu digits, decimal and unit-before-offer', () => {
  const lot = parseTranscript('మదనపల్లెలో ౩.౫ క్వింటాళ్లు పచ్చి మిర్చి ఉంది. వ్యాపారి కిలోకు ౪౧.౨౫ రూపాయలు ఇస్తారు.');
  assert.deepEqual(lot, { crop: 'chilli', region: 'madanapalle', quantity: '3.5', quantityUnit: 'q', offer: '41.25', offerUnit: 'kg', localCosts: '' });
  assert.equal(calculateLocal({ ...lot, localCosts: '0' }).net, 1443750);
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
  assert.equal(parseTranscript('I have 80 kg of mangoes in Guntur.').crop, 'crop-20');
});

test('reopening a transcript keeps manual corrections and only applies newly described details', () => {
  const previous = parseTranscript(sample.en);
  const corrected = { ...previous, crop: 'onion', quantity: '600', localCosts: '85' };
  assert.deepEqual(applyTranscript(corrected, previous, parseTranscript(sample.en)), corrected);

  const revised = parseTranscript('I have 500 kilos of tomatoes in Madanapalle. A local trader offered ₹1900 per quintal.');
  assert.deepEqual(applyTranscript(corrected, previous, revised), { ...corrected, offer: '1900', offerUnit: 'q' });
  const partial = parseTranscript('In Madanapalle. A local trader offered ₹8 per kg.');
  assert.deepEqual(applyTranscript(corrected, previous, partial), corrected);
});

test('validation enforces positive quantities and prices, meaningful precision and bounds', () => {
  const lot = { ...parseTranscript(sample.en), localCosts: '0' };
  assert.equal(Object.values(validateLot(lot)).some(Boolean), false);
  for (const quantity of ['0', '-2', '0.0004', '1000001', 'Infinity']) assert.equal(validateLot({ ...lot, quantity }).quantity, true);
  assert.equal(validateLot({ ...lot, quantityUnit: '__proto__' }).quantity, true);
  assert.equal(validateLot({ ...lot, offer: '1e3' }).offer, true);
  assert.equal(validateLot({ ...lot, localCosts: '' }).localCosts, true);
});

test('requested selling scenario and revised offer use exact amounts', () => {
  const lot = { ...parseTranscript(sample.en), localCosts: '0' };
  const local = calculateLocal(lot);
  assert.deepEqual(local, { grams: 500000, gross: 400000, cost: 0, net: 400000 });
  const [mad, pun, pal] = demoData(lot.region, lot.crop).rows;
  const madanapalle = estimateMarket(mad, local.grams, '600', '200', local.net);
  const punganur = estimateMarket(pun, local.grams, '1000', '200', local.net);
  const palamaner = estimateMarket(pal, local.grams, '2500', '200', local.net);
  assert.deepEqual([madanapalle.net, punganur.net, palamaner.net], [520000, 630000, 580000]);
  assert.equal(punganur.gross, 750000);
  assert.equal(punganur.difference, 230000);
  assert.ok(pal.paisePerQuintal > pun.paisePerQuintal);
  const revised = calculateLocal({ ...lot, offer: '13' });
  assert.equal(revised.net, 650000);
  assert.equal(estimateMarket(pun, revised.grams, '1000', '200', revised.net).difference, -20000);
  assert.equal(estimateMarket(pun, revised.grams, '1000', '0', revised.net).difference, 0);
  assert.equal(estimateMarket(mad, local.grams, '14000', '0', local.net).net, -800000);
});

test('missing weight or expenses preserve gross and withhold unsupported net comparisons', () => {
  const lot = parseTranscript(sample.en);
  const row = demoData(lot.region, lot.crop).rows[0];
  assert.equal(calculateLocal(lot).gross, 400000);
  assert.equal(calculateLocal(lot).net, null);
  assert.equal(calculateLocal({ ...lot, offer: '' }).gross, null);
  assert.equal(estimateMarket(row, null, '0', '0', null).gross, null);
  assert.equal(estimateMarket(row, 500000, '', '0', 400000).net, null);
  assert.equal(estimateMarket(row, 500000, '0', '', 400000).net, null);
  assert.equal(estimateMarket(row, 500000, '0', '0', null).difference, null);
  assert.equal(estimateMarket(row, 700000, '600', '200', 560000).difference, 200000);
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

test('price-only, weight-only, Telugu speech and Romanized crop aliases', () => {
  const basic = parseTranscript('What is the price of onions near Hyderabad?');
  assert.deepEqual([basic.crop, basic.region, basic.quantity, basic.offer], ['onion', 'hyderabad', '', '']);
  const weight = parseTranscript('I have five quintals of tomatoes near Madanapalle.');
  assert.deepEqual([lotGrams(weight), weight.offer], [500000, '']);
  const telugu = parseTranscript('పుంగనూరు దగ్గర ఐదు వందల కిలోల టమాటాలు. కిలోకి ఎనిమిది రూపాయలు.');
  assert.deepEqual([telugu.region, telugu.quantity, telugu.offer], ['punganur', '500', '8']);
  const mixed = parseTranscript('Pachi mirapa in Warangal, 17.5 kilos, quoted 15.50 per kilo.');
  assert.equal(mixed.crop, 'chilli');
  assert.equal(mixed.offer, '15.50');
  assert.equal(lotGrams({ ...mixed, quantity: '1', quantityUnit: 't' }), 1000000);
});

test('ambiguity, unknown crop, unsupported bag weights and invalid speech values', () => {
  assert.equal(interpretTranscript('Tomato in Hyderabad or Warangal').issues.region, 'ambiguous');
  assert.equal(interpretTranscript('Three bags of onions near Hyderabad.').issues.quantity, 'unsupportedWeight');
  assert.equal(parseTranscript('Unlisted crop name in Hyderabad').crop, '');
  assert.equal(parseTranscript('').quantity, '');
  assert.equal(parseTranscript('I have minus 500 kilos of onions').quantity, '');
  assert.equal(lotGrams(parseTranscript('I have 999999 tonnes of onions')), null);
  assert.equal(interpretTranscript('Tomato, 50 kg or 60 kg').issues.quantity, 'ambiguous');
});

test('voice changes cover expenses, offers, quantity, place and named mandi', () => {
  const lot = parseTranscript(sample.en);
  const rows = demoData(lot.region, lot.crop).rows;
  const change = raw => interpretUpdate(raw, rows, lot);
  assert.equal(change('Actually, I have seven hundred kilograms.').values.quantity, '700');
  assert.equal(change('Not tomatoes, onions.').values.crop, 'onion');
  assert.equal(change('I am near Punganur, not Madanapalle.').values.region, 'punganur');
  assert.equal(change('The trader now offers thirteen rupees per kilogram.').values.offer, '13');
  assert.deepEqual(change('Transport to Punganur costs one thousand rupees.').costs, { transport: '1000' });
  assert.deepEqual(change('Loading and other expenses will cost two hundred rupees.').costs, { selling: '200' });
  assert.equal(change('Compare Madanapalle instead.').market, 'Madanapalle');
  const multiple = change('Transport is twelve hundred rupees, other expenses are three hundred, and the local trader now offers eleven rupees.');
  assert.deepEqual(multiple.issues, []);
  assert.deepEqual(multiple.costs, { transport: '1200', selling: '300' });
  assert.equal(multiple.values.offer, '11');
  assert.equal(change('స్థానిక ఖర్చు సున్నా రూపాయలు').values.localCosts, '0');
  assert.deepEqual(change('రవాణా ఖర్చు వెయ్యి రూపాయలు').costs, { transport: '1000' });
  const fullCosts = change('Local selling costs are zero rupees, transport to Punganur costs one thousand rupees, other expenses are two hundred rupees.');
  assert.deepEqual(fullCosts.issues, []);
  assert.equal(fullCosts.values.localCosts, '0');
  assert.deepEqual(fullCosts.costs, { transport: '1000', selling: '200' });
  assert.deepEqual(change('Transport to Vijayawada is 500').issues, ['market']);
  assert.deepEqual(change('Transport costs -500').issues, ['transport']);
  assert.deepEqual(change('Transport is 500 or 700').issues, ['transport']);
});

test('discovery keeps the latest row for each mandi and separates dates and classifications', () => {
  const rows = demoData('madanapalle', 'tomato').rows;
  const old = { ...rows[0], date: '2026-11-01' };
  const alternatives = [{ ...rows[0], grade: 'Grade A' }, { ...rows[0], variety: 'Hybrid' }, { ...rows[1], grade: null }];
  const groups = discoveryGroups([old, ...rows, ...alternatives]);
  assert.equal(groups.length, 4);
  assert.equal(groups.flatMap(group => group.rows).length, 6);
  assert.equal(groups.some(group => group.date === old.date), false);
  assert.equal(indiaDate(new Date('2026-11-27T19:00:00Z')), '2026-11-28');
});

test('national crop names and Telugu aliases identify whole crops separately from processed products', () => {
  assert.equal(parseTranscript('I have 80 kg of dragon fruit').crop, 'crop-424');
  assert.equal(parseTranscript('మామిడికాయలు అమ్మాలి').crop, 'crop-20');
  assert.equal(parseTranscript('కందులు').crop, 'crop-45');
  assert.equal(parseTranscript('కందిపప్పు').crop, 'crop-214');
  assert.equal(parseTranscript('వేపుడు కాదు, whole red gram').crop, 'crop-45');
  assert.equal(parseTranscript('cotton seed').crop, 'crop-84');
  assert.equal(parseTranscript('wheat atta').crop, 'crop-240');
  assert.equal(interpretTranscript('నువ్వులు and wheat').issues.crop, 'ambiguous');
});
