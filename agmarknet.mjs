import { readFileSync } from 'node:fs';
import { crops, regions, demoData, fixed, normalizeDigits, officialSource, indiaDate } from './public/domain.mjs';
import { commodityCatalog } from './public/commodity-catalog.mjs';

export const endpoint = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
const snapshot = JSON.parse(readFileSync(new URL('./data/agmarknet-2023-10-18.json', import.meta.url), 'utf8'));
const marketTranslations = {
  Kalikiri: 'కలికిరి', Punganur: 'పుంగనూరు', Vayalapadu: 'వాయల్పాడు',
  Chevella: 'చేవెళ్ల', 'Mahboob Manison': 'మహబూబ్ మాన్షన్',
  'Mehndipatnam(Rythu Bazar)': 'మెహదీపట్నం రైతు బజార్', 'Ramakrisnapuram,RBZ': 'రామకృష్ణాపురం రైతు బజార్',
};
const canonical = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/[^a-z0-9]+/gu, '');
// OGD can return the official catalog label even for a query using its legacy API name.
const catalogLabels = new Map(commodityCatalog.map(([, label, api]) => [canonical(api), canonical(label)]));

export function reportDate(value) {
  const text = String(value ?? '').trim();
  const indian = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/u.exec(text);
  const iso = indian
    ? [indian[3], indian[2].padStart(2, '0'), indian[1].padStart(2, '0')].join('-')
    : text;
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(iso)) return null;
  const date = new Date(iso);
  return Number.isFinite(+date) && date.toISOString().startsWith(iso) ? iso : null;
}

export function officialRows(records, region, crop, provenance = {}) {
  if (crops[crop].priceUnit !== 'Quintal') return [];
  const area = typeof region === 'string' ? regions[region] : region;
  const districts = area.districts && new Set(area.districts.map(canonical));
  const commodity = canonical(crops[crop].api);
  const label = catalogLabels.get(commodity);
  const unique = new Map();
  const conflicts = new Set();
  const today = indiaDate(provenance.now);
  const classification = value => ['', 'na', 'other', 'others', 'unknown', 'notavailable', 'ungraded'].includes(canonical(value)) ? null : value;
  for (const source of records) {
    if (!source || typeof source !== 'object') continue;
    const row = Object.fromEntries(Object.entries(source).map(([key, value]) =>
      [canonical(key), normalizeDigits(value ?? '')]));
    const reportedCommodity = canonical(row.commodity);
    if ((districts && !districts.has(canonical(row.district))) || canonical(row.state) !== canonical(area.state) ||
        !reportedCommodity || (reportedCommodity !== commodity && reportedCommodity !== label)) continue;
    const date = reportDate(row.arrivaldate);
    const paisePerQuintal = fixed(row.modalprice ?? '', 2, 100000000);
    const min = fixed(row.minprice ?? '', 2, 100000000);
    const max = fixed(row.maxprice ?? '', 2, 100000000);
    if (!date || date > today || !row.market || !paisePerQuintal ||
        (min !== null && min > paisePerQuintal) || (max !== null && max < paisePerQuintal)) continue;
    const id = JSON.stringify([canonical(row.district), canonical(row.market), canonical(row.variety), canonical(row.grade), date]);
    if (unique.has(id)) {
      const existing = unique.get(id);
      if (existing.paisePerQuintal !== paisePerQuintal || existing.min !== min || existing.max !== max) conflicts.add(id);
      continue;
    }
    unique.set(id, {
      id, market: row.market, marketTe: Object.hasOwn(marketTranslations, row.market) ? marketTranslations[row.market] : undefined, district: row.district, state: row.state, variety: classification(row.variety), grade: classification(row.grade),
      date, paisePerQuintal, min, max, commodity: row.commodity, comparable: Boolean(classification(row.variety) && classification(row.grade)),
      priceUnit: 'INR/quintal', source: provenance.source || officialSource,
      fetchedAt: provenance.fetchedAt || null, snapshotDate: provenance.snapshotDate || null, transport: '', selling: '',
    });
  }
  return [...unique.values()].filter(row => !conflicts.has(row.id));
}

export function createPriceProvider({ key, request = fetch, maxCacheAge = 86400000, clock = Date.now } = {}) {
  const inFlight = new Map();
  const saved = new Map();
  const apiKey = key?.trim();
  async function read(area, crop) {
    const records = [];
    const limit = 1000;
    const signal = AbortSignal.timeout(8500);
    for (let offset = 0; offset < 5000; offset += limit) {
      const url = new URL(endpoint);
      url.search = new URLSearchParams({
        'api-key': apiKey, format: 'json', offset, limit,
        'filters[state]': area.state, 'filters[commodity]': crops[crop].api,
      });
      const response = await request(url, { signal, cache: 'no-store', redirect: 'error', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Price request failed');
      const data = await response.json();
      const total = Number(data.total);
      if (!Array.isArray(data.records) || data.total == null || !Number.isInteger(total) || total < 0 || total > 5000) {
        throw new Error('Unexpected price response');
      }
      records.push(...data.records);
      if (records.length >= total) return records;
      if (data.records.length !== limit) throw new Error('Incomplete price response');
    }
    throw new Error('Price response exceeded limit');
  }

  return async (region, crop, source = 'government') => {
    if (source === 'demo') return demoData(region, crop);
    const archiveRows = officialRows(snapshot.records, region, crop, { source: snapshot.source, snapshotDate: snapshot.report_date });
    const unavailable = (reason, checkedAt) => ({
      kind: 'unavailable', reason, rows: [],
      ...(checkedAt ? { checkedAt } : {}),
      archiveAvailable: source === 'government' && archiveRows.length > 0,
    });
    if (source === 'archive') {
      if (!archiveRows.length) return unavailable('no-records');
      return { kind: 'snapshot', rows: archiveRows, source: snapshot.source };
    }
    if (crops[crop].priceUnit !== 'Quintal') return unavailable('unverified-price-unit');
    if (!apiKey) return unavailable('not-configured');
    const area = typeof region === 'string' ? regions[region] : region;
    const cacheKey = area.state + '/' + crop;
    let pending = inFlight.get(cacheKey);
    if (!pending) {
      pending = read(area, crop).then(records => {
        const report = { records, time: clock() };
        saved.set(cacheKey, report);
        return report;
      }).finally(() => inFlight.delete(cacheKey));
      inFlight.set(cacheKey, pending);
    }
    try {
      const report = await pending;
      const checkedAt = new Date(report.time).toISOString();
      const rows = officialRows(report.records, region, crop, { now: new Date(report.time), fetchedAt: checkedAt });
      return rows.length ? { kind: 'official', checkedAt, rows } : unavailable('no-records', checkedAt);
    } catch {
      const time = clock();
      const checkedAt = new Date(time).toISOString();
      const report = saved.get(cacheKey);
      if (report && time - report.time <= maxCacheAge) {
        const rows = officialRows(report.records, region, crop, { now: new Date(time), fetchedAt: new Date(report.time).toISOString() });
        if (rows.length) return { kind: 'cached', checkedAt, rows };
      }
      return unavailable('feed-unavailable', checkedAt);
    }
  };
}
