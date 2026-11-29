import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPriceProvider, officialRows, reportDate } from '../agmarknet.mjs';
import { createServer } from '../server.mjs';

const row = {
  state: 'Telangana', district: 'Warangal', market: 'Enumamula', commodity: 'Tomato',
  variety: 'Hybrid', grade: 'FAQ', arrival_date: '15/01/2025', min_price: '1700',
  max_price: '2500', modal_price: '2,100',
};

test('accepts current AGMARKNET catalog names and rejects neighbouring commodity categories offered by the query', () => {
  const area = { state: 'Andhra Pradesh' };
  const prices = [
    { ...row, ...area, market: 'Chodavaram APMC', commodity: 'Paddy(Common)' },
    { ...row, ...area, market: 'Narsipatnam APMC', commodity: 'Paddy(Dhan)(Common)' },
    { ...row, ...area, market: 'Yellamanchili APMC', commodity: 'Paddy(Fine/Superfine/Grade A)' },
    { ...row, ...area, market: 'Visakhapatnam APMC', commodity: 'Rice' },
    { ...row, ...area, market: 'Kovur APMC', commodity: 'Paddy(Basmati)' },
    { ...row, market: 'Enumamula APMC', commodity: 'Paddy(Common)' },
  ];
  const markets = crop => officialRows(prices, area, crop).map(market => market.market);
  assert.deepEqual(markets('paddy'), ['Chodavaram APMC', 'Narsipatnam APMC']);
  assert.deepEqual(markets('crop-620'), ['Yellamanchili APMC']);
  assert.deepEqual(markets('crop-3'), ['Visakhapatnam APMC']);
  assert.deepEqual(markets('crop-343'), ['Kovur APMC']);
});

test('normalizes official field names, dates, prices, district aliases and missing market costs', () => {
  const [record] = officialRows([{ ...row, district: 'Warangal (Urban)' }], 'warangal', 'tomato');
  assert.equal(record.date, '2025-01-15');
  assert.equal(record.paisePerQuintal, 210000);
  assert.equal(record.transport, '');
  assert.equal(record.selling, '');
});

test('drops bad or conflicting prices, ambiguous grades and districts outside the confirmed area', () => {
  const wrong = [{ ...row, district: 'Hyderabad' }, { ...row, modal_price: '' }, { ...row, modal_price: '-1' },
    { ...row, arrival_date: '31/02/2025' }, { ...row, modal_price: '5000' }, { ...row, state: 'Maharashtra' },
    { ...row, arrival_date: '2050-02-01' }];
  assert.deepEqual(officialRows(wrong, 'warangal', 'tomato'), []);
  assert.deepEqual(officialRows([row, { ...row, modal_price: '2200' }], 'warangal', 'tomato'), []);
  assert.equal(officialRows([row, row], 'warangal', 'tomato').length, 1);
  assert.equal(reportDate('29/02/2024'), '2024-02-29');
});

test('queries the official endpoint with the expected filter, deduplicates concurrent requests and never leaks the key', async () => {
  let calls = 0;
  const provider = createPriceProvider({ key: 'test-key', request: async (url, { signal, redirect, cache }) => {
    assert.ok(signal);
    assert.equal(redirect, 'error');
    assert.equal(cache, 'no-store');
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
  assert.deepEqual(b, { kind: 'unavailable', reason: 'no-records', rows: [], archiveAvailable: true, checkedAt: a.checkedAt });
  assert.equal(calls, 1);
  assert.equal(JSON.stringify([a, b]).includes('test-key'), false);
});

test('consecutive searches fetch the upstream again and preserve the original price report date', async () => {
  let time = Date.parse('2025-01-15T10:00:00Z');
  let calls = 0;
  const provider = createPriceProvider({ key: 'test-key', clock: () => time,
    request: async () => Response.json({
      total: 1, records: [{ ...row, modal_price: ++calls === 1 ? '2100' : '2200' }],
    }),
  });
  const first = await provider('warangal', 'tomato');
  time += 1000;
  const second = await provider('warangal', 'tomato');
  assert.equal(calls, 2);
  assert.equal(first.checkedAt, '2025-01-15T10:00:00.000Z');
  assert.equal(second.checkedAt, '2025-01-15T10:00:01.000Z');
  assert.equal(second.rows[0].fetchedAt, second.checkedAt);
  assert.equal(second.rows[0].date, first.rows[0].date);
  assert.equal(second.rows[0].paisePerQuintal, 220000);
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
  const unavailable = await provider('warangal', 'tomato');
  assert.match(unavailable.checkedAt, /Z$/u);
  assert.deepEqual(unavailable, { kind: 'unavailable', reason: 'feed-unavailable', rows: [], archiveAvailable: false, checkedAt: unavailable.checkedAt });
  failing = false;
  assert.equal((await provider('warangal', 'tomato')).rows.length, 1);
  assert.deepEqual(offsets, [0, 1000]);
});

test('missing keys and malformed feeds return no prices until an example is explicitly requested', async () => {
  let calls = 0;
  const request = async () => { calls++; throw new Error('Unexpected network request'); };
  const keyless = createPriceProvider({ request });
  assert.deepEqual(await keyless('warangal', 'tomato'), {
    kind: 'unavailable', reason: 'not-configured', rows: [], archiveAvailable: false,
  });
  assert.deepEqual(await keyless('warangal', 'tomato', 'archive'), {
    kind: 'unavailable', reason: 'no-records', rows: [], archiveAvailable: false,
  });
  assert.equal((await keyless('warangal', 'tomato', 'demo')).kind, 'demo');
  assert.equal(calls, 0);
  const broken = createPriceProvider({ key: 'test-key', request: async () => Response.json({ records: [row] }) });
  const unavailable = await broken('warangal', 'tomato');
  assert.deepEqual(unavailable, {
    kind: 'unavailable', reason: 'feed-unavailable', rows: [], archiveAvailable: false, checkedAt: unavailable.checkedAt,
  });
});

test('a failed government feed offers access to a separately requested dated archive', async () => {
  const request = async () => { throw new Error('Offline'); };
  const configured = createPriceProvider({ key: 'test-key', request });
  const unavailable = await configured('hyderabad', 'tomato');
  assert.deepEqual(unavailable, {
    kind: 'unavailable', reason: 'feed-unavailable', rows: [], archiveAvailable: true, checkedAt: unavailable.checkedAt,
  });
  const archive = await configured('hyderabad', 'tomato', 'archive');
  assert.equal(archive.kind, 'snapshot');
  assert.equal(archive.rows[0].date, '2023-10-18');
  assert.equal(archive.rows[0].paisePerQuintal, 120000);
  assert.ok(archive.source.startsWith('https://www.data.gov.in/'));
  assert.equal(archive.rows.every(record => !record.selling && !record.transport), true);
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
  assert.match(app.headers.get('permissions-policy'), /geolocation=\(self\)/u);
  for (const path of ['/guide.mjs', '/speech.mjs', '/conversation.mjs', '/nearby.mjs']) {
    const script = await fetch(base + path);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type'), /javascript/u);
  }
  for (const asset of ['farmers-harvest.webp', 'sale-checklist.webp', 'crop-tomato.webp', 'crop-onion.webp', 'crop-chilli.webp']) {
    const illustration = await fetch(base + '/assets/' + asset, { method: 'HEAD' });
    assert.equal(illustration.status, 200);
    assert.equal(illustration.headers.get('content-type'), 'image/webp');
  }
  assert.deepEqual(await (await fetch(base + '/health')).json(), { ok: true });
  assert.deepEqual(await (await fetch(base + '/api/status')).json(), { governmentFeedConfigured: false });
  assert.equal((await fetch(base + '/api/prices?region=warangal&crop=__proto__')).status, 400);
  const locations = await fetch(base + '/market-locations.json');
  assert.equal(locations.status, 200);
  assert.ok((await locations.json()).length > 1000);
  const directory = await (await fetch(base + '/market-directory.json')).json();
  assert.ok(directory.markets.some(([id, state, district, market]) => id === 964 &&
    state === 'Andhra Pradesh' && district === 'Nandyal' && market === 'Nandyal APMC'));
  const stateLookUp = base + '/api/prices?state=Telangana&crop=onion';
  const stateResult = await (await fetch(stateLookUp)).json();
  assert.equal(stateResult.reason, 'not-configured');
  assert.equal((await fetch(stateLookUp + '&source=demo')).status, 400);
  const unit = await (await fetch(base + '/api/prices?state=Telangana&crop=crop-39')).json();
  assert.equal(unit.reason, 'unverified-price-unit');
  const place = await (await fetch(base + '/api/places?q=Amritsar')).json();
  assert.equal(place[0].state, 'Punjab');
  const misspelling = '/api/places?' + new URLSearchParams({ q: 'Laslgaon, Nashik, Maharashtra' });
  assert.deepEqual(await (await fetch(base + misspelling)).json(), []);
  const suggested = await (await fetch(base + misspelling + '&suggestions=1')).json();
  assert.ok(suggested.some(candidate => candidate.label === 'Lāsalgaon' && candidate.suggested));
  assert.equal((await fetch(base + '/api/places')).status, 400);
  const query = base + '/api/prices?region=hyderabad&crop=onion';
  const initial = await (await fetch(query)).json();
  assert.deepEqual(initial, { kind: 'unavailable', reason: 'not-configured', rows: [], archiveAvailable: true });
  const prices = await (await fetch(query + '&source=archive')).json();
  assert.equal(prices.kind, 'snapshot');
  assert.equal(prices.rows.length, 4);
  assert.equal(prices.rows.every(price => price.date === '2023-10-18'), true);
  const demo = await (await fetch(base + '/api/prices?region=hyderabad&crop=onion&source=demo')).json();
  assert.equal(demo.kind, 'demo');
  assert.equal(demo.rows.length, 3);
});

test('normalization retains provenance and keeps unknown grades for price reference only', () => {
  const reports = officialRows([{ ...row, grade: '' }, { ...row, variety: '' }], 'warangal', 'tomato',
    { now: new Date('2025-01-15T10:00:00Z'), fetchedAt: '2025-01-15T10:00:00Z' });
  assert.equal(reports.length, 2);
  assert.ok(reports.every(record => !record.comparable && record.priceUnit === 'INR/quintal'));
  assert.deepEqual([reports[0].grade, reports[1].variety, reports[0].min, reports[0].max], [null, null, 170000, 250000]);
  assert.equal(reports[0].fetchedAt, '2025-01-15T10:00:00Z');
  assert.match(reports[0].source, /data.gov.in/);
});

test('timeout uses only explicitly identified saved government records within the limit', async () => {
  let time = Date.parse('2025-01-15T10:00:00Z');
  let offline = false;
  const provider = createPriceProvider({ key: 'fixture', maxCacheAge: 1000, clock: () => time,
    request: async (_url, { signal }) => {
      assert.ok(signal);
      if (offline) throw new DOMException('Request timed out', 'TimeoutError');
      return Response.json({ total: 1, records: [row] });
    } });
  const official = await provider('warangal', 'tomato');
  assert.equal(official.kind, 'official');
  assert.equal(official.rows[0].date, '2025-01-15');
  offline = true;
  time += 51;
  const saved = await provider('warangal', 'tomato');
  assert.equal(saved.kind, 'cached');
  assert.equal(saved.rows[0].fetchedAt, official.rows[0].fetchedAt);
  assert.equal(saved.checkedAt, new Date(time).toISOString());
  assert.notEqual(saved.checkedAt, saved.rows[0].fetchedAt);
  time += 1000;
  assert.equal((await provider('warangal', 'tomato')).kind, 'unavailable');
});
