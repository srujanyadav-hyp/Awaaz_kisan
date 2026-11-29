import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createConversation } from '../public/conversation.mjs';
import { distanceKm, fetchNearbyPrices, makeLocationIndex, requestDeviceLocation, teluguPlaceLabel } from '../public/nearby.mjs';
import { guidedStrings } from '../public/strings.mjs';

const index = makeLocationIndex([
  ['Telangana', 'Warangal', 'Near', 17.9, 79.6],
  ['Telangana', 'Warangal', 'Outer', 17.9, 80.3],
  ['Andhra Pradesh', 'Chittoor', 'Border', 17.5, 79.6],
  ['Telangana', 'Warangal', 'Far', 17.9, 81],
  ['Telangana', 'Warangal', 'Twin', 17.9, 79.62],
  ['Andhra Pradesh', 'Chittoor', 'Twin', 17.9, 79.63],
]);
const origin = index.resolvePlace('I live near Near');
const row = (market, price, state = 'Telangana') => ({
  id: market, market, date: '2026-01-01', paisePerQuintal: price, variety: 'Local', grade: 'FAQ',
  state, district: state === 'Telangana' ? 'Warangal' : 'Chittor',
});

test('distance is in kilometres and an ambiguous town requires the district', () => {
  assert.equal(distanceKm(origin, origin), 0);
  assert.ok(Math.abs(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 }) - 111.2) < 0.1);
  assert.equal(index.resolvePlace('Twin'), null);
  assert.equal(index.resolvePlace('Twin, Chittoor')?.state, 'Andhra Pradesh');
  assert.equal(index.resolvePlace('Neverland'), null);
});

test('ranking excludes out-of-range and unmapped mandis and keeps coordinates off the wire', async () => {
  const states = [];
  const data = await fetchNearbyPrices('tomato', origin, index, undefined, async path => {
    const query = new URL(path, 'https://example.com').searchParams;
    assert.deepEqual([...query.keys()], ['crop', 'state', 'source']);
    assert.equal(query.get('source'), 'government');
    const state = query.get('state');
    states.push(state);
    const rows = state === 'Telangana' ? [row('Near', 20000), row('Outer', 50000), row('Far', 70000), row('Unknown', 90000)] :
      [row('Border', 30000, 'Andhra Pradesh')];
    return Response.json({ rows, kind: 'official' });
  });
  assert.deepEqual(states.sort(), ['Andhra Pradesh', 'Telangana']);
  assert.deepEqual(data.rows.map(item => item.market), ['Outer', 'Border', 'Near']);
  assert.ok(data.rows.every(item => item.distanceKm <= 100));
  const guide = createConversation(async () => data, { live: true, resolvePlace: index.resolvePlace });
  await guide.answer('Near');
  await guide.answer('tomato');
  await guide.answer('yes');
  assert.deepEqual(guide.state.options.map(item => item.market), ['Outer', 'Border', 'Near']);
  await guide.answer('fifty kilometres');
  assert.deepEqual(guide.state.options.map(item => item.market), ['Border', 'Near']);
  await guide.answer('one hundred kilometres');
  assert.deepEqual(guide.state.options.map(item => item.market), ['Outer', 'Border', 'Near']);
});

test('live lookup rejects a fictional or archive response and marks partially unavailable coverage', async () => {
  const sample = await fetchNearbyPrices('tomato', origin, index, undefined, async () => Response.json({ kind: 'demo', rows: [row('Near', 50000)] }));
  assert.deepEqual(sample.rows, []);
  assert.equal(sample.kind, 'unavailable');
  const partial = await fetchNearbyPrices('tomato', origin, index, undefined, async path => path.includes('Telangana') ?
    Response.json({ kind: 'official', rows: [row('Near', 50000)] }) :
    new Response('', { status: 503 }));
  assert.equal(partial.partial, true);
  assert.equal(partial.rows.length, 1);
});

test('empty searches distinguish missing market locations, distance and feed coverage', async () => {
  const get = (rows, reason = 'no-records') => fetchNearbyPrices('tomato', origin, index, undefined, async path => {
    if (reason === 'partial-feed' && path.includes('Telangana')) return new Response('', { status: 503 });
    return Response.json(rows.length && path.includes('Telangana') ?
      { kind: 'official', rows } : { kind: 'unavailable', reason: 'no-records', rows: [] });
  });
  assert.equal((await get([row('Unknown', 50000)])).reason, 'unmapped-reports');
  assert.equal((await get([row('Far', 50000)])).reason, 'outside-radius');
  assert.equal((await get([])).reason, 'no-records');
  assert.equal((await get([], 'partial-feed')).reason, 'partial-feed');
});

test('Telugu search results name Guntur and explain why a potato report could not be shown', () => {
  const te = guidedStrings.te;
  assert.equal(teluguPlaceLabel('Guntur'), 'గుంటూరు');
  assert.equal(teluguPlaceLabel('Nandyāl'), 'నంద్యాల');
  assert.equal(te.radiusLabel(50), '50 కి.మీ. పరిధి');
  assert.match(te.searchSummary(100, teluguPlaceLabel('Guntur'), true, false), /^గుంటూరు నుంచి 100 కి\.మీ\. లోపు/u);
  const unmapped = te.nearbyUnavailable('unmapped-reports', 100, 'బంగాళాదుంప', false);
  assert.equal(unmapped.title, 'కొన్ని మండీల దూరం తెలియదు');
  assert.match(unmapped.detail, /ధరలు నమోదయ్యాయి.+పరిధిలో ఉన్నాయో తెలియదు/u);
  const notReported = te.nearbyUnavailable('no-nearby-reports', 50, 'బంగాళాదుంప', false);
  assert.match(notReported.title, /ఈ పరిధిలో బంగాళాదుంప ధరలు దొరకలేదు/u);
  assert.match(notReported.detail, /వంద కిలోమీటర్లు/u);
});

test('Nandyal is found before the crop and remains known when nearby markets have no carrot report', async () => {
  const { findIndiaPlaces } = await import('../india-places.mjs');
  const { markets } = JSON.parse(readFileSync(new URL('../data/agmarknet-market-directory.json', import.meta.url)));
  const points = JSON.parse(readFileSync(new URL('../data/market-locations.json', import.meta.url)));
  const published = makeLocationIndex(points, markets);
  const requestedCrops = [];
  const flow = createConversation((crop, place, _source, signal, nearbyMarkets) =>
    fetchNearbyPrices(crop, place, published, signal, async path => {
      const query = new URL(path, 'https://example.com').searchParams;
      requestedCrops.push(query.get('crop'));
      if (query.get('state') === 'Andhra Pradesh' && crop === 'paddy') {
        return Response.json({ kind: 'official', rows: [{
          ...row('Nandyal APMC', 245500, 'Andhra Pradesh'), district: 'Nandyal', commodity: 'Paddy(Common)',
        }] });
      }
      if (query.get('state') === 'Telangana' && crop === 'carrot') {
        return Response.json({ kind: 'official', rows: [row('Unmapped Hyderabad market', 330000)] });
      }
      return Response.json({ kind: 'unavailable', reason: 'no-records', rows: [] });
    }, nearbyMarkets), { live: true, resolvePlace: findIndiaPlaces, findMarkets: published.nearbyMarkets });
  await flow.answer('Nandyal');
  assert.equal(flow.state.issue, 'ambiguousPlace');
  await flow.answer('Andhra Pradesh');
  assert.equal(flow.state.stage, 'crop');
  assert.equal(flow.state.nearbyMarkets[0].id, 964);
  assert.deepEqual(requestedCrops, []);
  await flow.answer('క్యారెట్');
  await flow.answer('అవును');
  assert.equal(flow.state.data.reason, 'no-nearby-reports');
  assert.equal(flow.state.nearbyMarkets[0].market, 'Nandyal APMC');
  assert.deepEqual(flow.state.options, []);
  await flow.answer('పంట మార్చండి');
  await flow.answer('వడ్లు');
  await flow.answer('అవును');
  await flow.answer('50 km');
  assert.equal(flow.state.stage, 'markets');
  assert.equal(flow.state.options[0].market, 'Nandyal APMC');
});

test('Visakhapatnam Rice survives market matching with a labelled area and a district check', async () => {
  const { findIndiaPlaces } = await import('../india-places.mjs');
  const [vizag, ...otherPlaces] = await findIndiaPlaces('Visakhapatnam, Andhra Pradesh');
  assert.equal(vizag.label, 'Visakhapatnam');
  assert.deepEqual(otherPlaces, []);
  const published = makeLocationIndex(JSON.parse(readFileSync(new URL('../data/market-locations.json', import.meta.url))));
  const rice = { ...row('Visakhapatnam APMC', 640000, 'Andhra Pradesh'), district: 'Visakhapatnam', commodity: 'Rice' };
  const guide = createConversation((crop, origin) => fetchNearbyPrices(crop, origin, published, undefined, async path => {
    const query = new URL(path, 'https://example.com').searchParams;
    assert.equal(query.get('crop'), 'crop-3');
    assert.equal(query.get('state'), 'Andhra Pradesh');
    return Response.json({ kind: 'official', rows: [rice, { ...rice, market: 'Tadikonda APMC', district: 'Guntur' }] });
  }), { live: true, resolvePlace: findIndiaPlaces });
  await guide.answer('Visakhapatnam, Andhra Pradesh');
  await guide.answer('బియ్యం');
  await guide.answer('yes');
  assert.equal(guide.state.stage, 'markets');
  assert.equal(guide.state.options.length, 1);
  assert.equal(guide.state.options[0].market, 'Visakhapatnam APMC');
  assert.equal(guide.state.options[0].approximateMarket, true);
  await guide.answer('fifty kilometres');
  assert.equal(guide.state.options[0].market, 'Visakhapatnam APMC');
  assert.deepEqual(published.nearbyRows([{ ...rice, district: 'Guntur' }], vizag, 100), []);
  const [kurnool] = await findIndiaPlaces('Kurnool, Andhra Pradesh');
  const pattikonda = { ...rice, market: 'Pattikonda APMC', district: 'Kurnool', commodity: 'Tomato' };
  assert.deepEqual(published.nearbyRows([pattikonda], kurnool, 50), []);
  assert.equal(published.nearbyRows([pattikonda], kurnool, 100)[0].approximateMarket, true);
});

test('location permission denial asks for a town and a valid position skips that question', async () => {
  const denied = { getCurrentPosition(_success, error) { error({ code: 1 }); } };
  const granted = { getCurrentPosition(success) { success({ coords: { ...origin, accuracy: 30 } }); } };
  assert.equal(await requestDeviceLocation(denied), null);
  const live = createConversation(async () => ({ kind: 'unavailable', rows: [] }), { live: true, resolvePlace: index.resolvePlace });
  live.setOrigin(await requestDeviceLocation(denied));
  assert.equal(live.state.stage, 'region');
  live.setOrigin(await requestDeviceLocation(granted));
  assert.equal(live.state.stage, 'crop');
  assert.equal(live.state.origin.label, undefined);
  await live.answer('tomato');
  await live.answer('yes');
  await live.answer('try example');
  assert.equal(live.state.stage, 'unavailable');
  assert.equal(live.state.source, 'government');
});

test('production location catalogue maps key prototype towns using published coordinates', () => {
  const data = JSON.parse(readFileSync(new URL('../data/market-locations.json', import.meta.url)));
  const published = makeLocationIndex(data);
  for (const town of ['Madanapalle', 'Hyderabad', 'Warangal', 'Punganur', 'మదనపల్లె దగ్గర']) {
    assert.ok(published.resolvePlace(town), town);
  }
  const madanapalle = published.resolvePlace('Madanapalle');
  const punganur = published.resolvePlace('Punganur');
  assert.ok(distanceKm(madanapalle, punganur) > 20 && distanceKm(madanapalle, punganur) < 30);
});

test('national place index resolves places outside the original regions and disambiguates by district', async () => {
  const { findIndiaPlaces } = await import('../india-places.mjs');
  for (const [name, state] of [['Lasalgaon', 'Maharashtra'], ['Lucknow', 'Uttar Pradesh'], ['Amritsar', 'Punjab'],
    ['Agartala', 'Tripura'], ['Kolkata', 'West Bengal'], ['హైదరాబాద్', 'Telangana']]) {
    const matches = await findIndiaPlaces(name);
    assert.equal(matches.length, 1, name);
    assert.equal(matches[0].state, state, name);
    assert.ok(matches[0].approximate, name);
  }
  assert.equal((await findIndiaPlaces('Rampur')).length > 1, true);
  assert.equal((await findIndiaPlaces('Rampur, Rampur, Uttar Pradesh')).length, 1);
  assert.deepEqual(await findIndiaPlaces('Nonexistent Town Zzz'), []);
  const mapped = JSON.parse(readFileSync(new URL('../data/market-locations.json', import.meta.url)));
  assert.ok(new Set(mapped.map(point => point[0])).size >= 30);
});

test('spoken place names accept state-first order and exact gazetteer aliases', async () => {
  const { findIndiaPlaces } = await import('../india-places.mjs');
  const expected = await findIndiaPlaces('Visakhapatnam, Andhra Pradesh');
  assert.equal(expected.length, 1);
  for (const answer of [
    'Andhra Pradesh, Visakhapatnam.', 'Andhra Pradesh Visakhapatnam', 'Visakhapatnam Andhra Pradesh',
    'ఆంధ్ర ప్రదేశ్, విశాఖపట్నం', 'ஆந்திரப் பிரதேசம், விசாகப்பட்டினம்.', 'விசாகப்பட்டினம், Andhra Pradesh',
  ]) {
    assert.deepEqual(await findIndiaPlaces(answer), expected, answer);
  }
  assert.deepEqual(await findIndiaPlaces('Visakhapatnam, Telangana'), []);
  assert.deepEqual(await findIndiaPlaces('Andhra Pradesh, Visakhapatnam, Tamil Nadu'), []);
  assert.deepEqual(await findIndiaPlaces('Andhra Pradesh'), []);
  assert.equal((await findIndiaPlaces('Annamayya, Madanapalle'))[0]?.district, 'Annamayya');

  const flow = createConversation(undefined, { live: true, resolvePlace: findIndiaPlaces });
  await flow.answer('தெரியாத ஊர்');
  assert.equal(flow.state.issue, 'unsupportedTranscript');
  await flow.answer('Andhra Pradesh, Visakhapatnam.');
  assert.equal(flow.state.stage, 'crop');
  assert.equal(flow.state.issue, '');
  flow.reset();
  await flow.answer('ஆந்திரப் பிரதேசம், விசாகப்பட்டினம்.');
  assert.equal(flow.state.stage, 'crop');
  assert.equal(flow.state.origin.label, 'Visakhapatnam');
  assert.equal(flow.state.lastAnswer, '');
});

test('ambiguous towns stay unconfirmed until a district or state identifies one', async () => {
  const places = [
    { label: 'Rampur', district: 'Rampur', state: 'Uttar Pradesh' },
    { label: 'Rampur', district: 'Deoria', state: 'Uttar Pradesh' },
    { label: 'Rampur', district: 'Sambalpur', state: 'Odisha' },
  ];
  const flow = createConversation(async () => ({ kind: 'unavailable', rows: [] }),
    { live: true, resolvePlace: () => places });
  await flow.answer('Rampur');
  assert.equal(flow.state.issue, 'ambiguousPlace');
  await flow.answer('Uttar Pradesh');
  assert.equal(flow.state.placeCandidates.length, 2);
  assert.equal(flow.state.stage, 'region');
  await flow.answer('Rampur district');
  assert.equal(flow.state.stage, 'crop');
  assert.equal(flow.state.origin.district, 'Rampur');
});

test('Telugu sentences from dictation resolve the same town as a bare name', async () => {
  const { findIndiaPlaces } = await import('../india-places.mjs');
  const bare = await findIndiaPlaces('హైదరాబాద్');
  assert.equal(bare.length, 1);
  assert.deepEqual(await findIndiaPlaces('నేను హైదరాబాద్‌లో ఉన్నాను.'), bare);
  assert.deepEqual(await findIndiaPlaces('మా ఊరు హైదరాబాద్ దగ్గర ఉంది.'), bare);
});
