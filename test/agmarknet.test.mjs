import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPriceProvider, officialRows, reportDate } from '../agmarknet.mjs';
import { createServer } from '../server.mjs';

const row = {
  state: 'Telangana', district: 'Warangal', market: 'Enumamula', commodity: 'Tomato',
  variety: 'Hybrid', grade: 'FAQ', arrival_date: '15/01/2025', min_price: '1700',
  max_price: '2500', modal_price: '2,100',
};

test('normalizes official field names, dates, prices, district aliases and missing market costs', () => {
  const [record] = officialRows([{ ...row, district: 'Warangal (Urban)' }], 'warangal', 'tomato');
  assert.equal(record.date, '2025-01-15');
  assert.equal(record.paisePerQuintal, 210000);
  assert.equal(record.transport, '');
  assert.equal(record.selling, '');
});

test('drops bad or conflicting prices, ambiguous grades and districts outside the confirmed area', () => {
  const wrong = [{ ...row, district: 'Hyderabad' }, { ...row, grade: 'Other' }, { ...row, variety: '' },
    { ...row, arrival_date: '31/02/2025' }, { ...row, modal_price: '5000' }, { ...row, state: 'Maharashtra' },
    { ...row, arrival_date: '2050-02-01' }];
  assert.deepEqual(officialRows(wrong, 'warangal', 'tomato'), []);
  assert.deepEqual(officialRows([row, { ...row, modal_price: '2200' }], 'warangal', 'tomato'), []);
  assert.equal(officialRows([row, row], 'warangal', 'tomato').length, 1);
  assert.equal(reportDate('29/02/2024'), '2024-02-29');
});

test('queries the official endpoint with the expected filter, deduplicates concurrent requests and never leaks the key', async () => {
  let calls = 0;
  const provider = createPriceProvider({ key: 'test-key', request: async (url, { signal, redirect }) => {
    assert.ok(signal);
    assert.equal(redirect, 'error');
    assert.equal(url.hostname, 'api.data.gov.in');
    assert.equal(url.searchParams.get('filters[state]'), 'Telangana');
    assert.equal(url.searchParams.get('filters[commodity]'), 'Tomato');
    assert.equal(url.searchParams.get('api-key'), 'test-key');
    calls++;
    return Response.json({ total: 1, records: [row] });
  } });
  const [a, b] = await Promise.all([provider('warangal', 'tomato'), provider('hyderabad', 'tomato')]);
  assert.equal(a.kind, 'official');
  assert.equal(a.rows.length, 1);
  assert.equal(b.kind, 'official');
  assert.equal(b.rows.length, 0);
  assert.equal(calls, 1);
  assert.equal(JSON.stringify([a, b]).includes('test-key'), false);
});

test('pagination requests the next page, and rate-limit fallback can retry', async () => {
  const offsets = [];
  let failing = true;
  const provider = createPriceProvider({ key: 'test-key', request: async url => {
    if (failing) return new Response('', { status: 429 });
    const offset = Number(url.searchParams.get('offset'));
    offsets.push(offset);
    return Response.json({ total: 1001, records: offset === 0 ? Array.from({ length: 1000 }, () => ({ ...row, district: 'Other' })) : [row] });
  } });
  assert.equal((await provider('warangal', 'tomato')).reason, 'unavailable');
  failing = false;
  assert.equal((await provider('warangal', 'tomato')).rows.length, 1);
  assert.deepEqual(offsets, [0, 1000]);
});

test('missing keys skip the network and malformed responses are explicitly fictional', async () => {
  const request = async () => { throw new Error('Network should be skipped'); };
  const fallback = await createPriceProvider({ request })('warangal', 'tomato');
  assert.equal(fallback.kind, 'demo');
  assert.equal(fallback.reason, 'snapshot-missing');
  const broken = createPriceProvider({ key: 'test-key', request: async () => Response.json({ records: [{ ...row }] }) });
  assert.equal((await broken('warangal', 'tomato')).reason, 'unavailable');
});

test('the government archive opens without a key, and remains available when the keyed feed fails', async () => {
  const request = async () => { throw new Error('Offline'); };
  const configured = createPriceProvider({ key: 'test-key', request });
  const archive = await configured('hyderabad', 'tomato', 'archive');
  const dated = await configured('hyderabad', 'tomato');
  assert.equal(archive.reason, 'snapshot');
  assert.equal(dated.reason, 'unavailable');
  assert.equal(dated.kind, 'snapshot');
  assert.equal(dated.rows[0].date, '2023-10-18');
  assert.equal(dated.rows[0].paisePerQuintal, 120000);
  assert.ok(dated.source.startsWith('https://www.data.gov.in/'));
  assert.equal(dated.rows.every(record => !record.selling && !record.transport), true);
});

test('HTTP entry points serve the no-secret app, status, validation and labeled fictional data', async t => {
  const server = createServer({ key: '' });
  t.after(() => server.close());
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const app = await fetch(base);
  assert.equal(app.status, 200);
  assert.match(await app.text(), /Awaaz Kisan/u);
  assert.match(app.headers.get('permissions-policy'), /microphone=\(\)/u);
  for (const asset of ['farming-community.webp', 'sale-checklist.webp']) {
    const illustration = await fetch(base + '/assets/' + asset, { method: 'HEAD' });
    assert.equal(illustration.status, 200);
    assert.equal(illustration.headers.get('content-type'), 'image/webp');
  }
  assert.deepEqual(await (await fetch(base + '/health')).json(), { ok: true });
  assert.deepEqual(await (await fetch(base + '/api/status')).json(), { governmentFeedConfigured: false });
  assert.equal((await fetch(base + '/api/prices?region=warangal&crop=__proto__')).status, 400);
  const prices = await (await fetch(base + '/api/prices?region=hyderabad&crop=onion')).json();
  assert.equal(prices.kind, 'snapshot');
  assert.equal(prices.rows.length, 4);
  assert.equal(prices.rows.every(price => price.date === '2023-10-18'), true);
  const demo = await (await fetch(base + '/api/prices?region=hyderabad&crop=onion&source=demo')).json();
  assert.equal(demo.kind, 'demo');
  assert.equal(demo.rows.length, 3);
});
