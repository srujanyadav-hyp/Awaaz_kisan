import { readFileSync } from 'node:fs';
import { crops, regions, demoData, fixed, normalizeDigits } from './public/domain.mjs';

export const endpoint = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
const snapshot = JSON.parse(readFileSync(new URL('./data/agmarknet-2023-10-18.json', import.meta.url), 'utf8'));
const marketTranslations = {
  Kalikiri: 'కలికిరి', Punganur: 'పుంగనూరు', Vayalapadu: 'వాయల్పాడు',
  Chevella: 'చేవెళ్ల', 'Mahboob Manison': 'మహబూబ్ మాన్షన్',
  'Mehndipatnam(Rythu Bazar)': 'మెహదీపట్నం రైతు బజార్', 'Ramakrisnapuram,RBZ': 'రామకృష్ణాపురం రైతు బజార్',
};
const canonical = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/[^a-z0-9]+/gu, '');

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

export function officialRows(records, region, crop) {
  const area = regions[region];
  const districts = new Set(area.districts.map(canonical));
  const unique = new Map();
  const conflicts = new Set();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  for (const source of records) {
    if (!source || typeof source !== 'object') continue;
    const row = Object.fromEntries(Object.entries(source).map(([key, value]) =>
      [canonical(key), normalizeDigits(value ?? '')]));
    if (!districts.has(canonical(row.district)) || canonical(row.state) !== canonical(area.state) ||
        canonical(row.commodity) !== canonical(crops[crop].api)) continue;
    const date = reportDate(row.arrivaldate);
    const paisePerQuintal = fixed(row.modalprice ?? '', 2, 100000000);
    const min = fixed(row.minprice ?? '', 2, 100000000);
    const max = fixed(row.maxprice ?? '', 2, 100000000);
    if (!date || date > today || !row.market || !paisePerQuintal ||
        (min !== null && min > paisePerQuintal) || (max !== null && max < paisePerQuintal) ||
        [row.variety, row.grade].some(value => ['', 'na', 'other', 'others', 'unknown', 'notavailable', 'ungraded'].includes(canonical(value)))) continue;
    const id = JSON.stringify([canonical(row.district), canonical(row.market), canonical(row.variety), canonical(row.grade), date]);
    if (unique.has(id) && unique.get(id).paisePerQuintal !== paisePerQuintal) conflicts.add(id);
    unique.set(id, {
      id, market: row.market, marketTe: Object.hasOwn(marketTranslations, row.market) ? marketTranslations[row.market] : undefined, district: row.district, state: row.state, variety: row.variety, grade: row.grade,
      date, paisePerQuintal, transport: '', selling: '',
    });
  }
  return [...unique.values()].filter(row => !conflicts.has(row.id));
}

export function createPriceProvider({ key, request = fetch, ttl = 5 * 60 * 1000 } = {}) {
  const cache = new Map();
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
      const response = await request(url, { signal, redirect: 'error', headers: { Accept: 'application/json' } });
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
    const archiveRows = officialRows(snapshot.records, region, crop);
    const unavailable = reason => ({
      kind: 'unavailable', reason, rows: [],
      archiveAvailable: source === 'government' && archiveRows.length > 0,
    });
    if (source === 'archive') {
      if (!archiveRows.length) return unavailable('no-records');
      return { kind: 'snapshot', rows: archiveRows, source: snapshot.source };
    }
    if (!apiKey) return unavailable('not-configured');
    const area = regions[region];
    const cacheKey = area.state + '/' + crop;
    let entry = cache.get(cacheKey);
    if (!entry || entry.expires < Date.now()) {
      const pending = read(area, crop);
      entry = { pending, expires: Date.now() + ttl };
      cache.set(cacheKey, entry);
      pending.catch(() => { if (cache.get(cacheKey) === entry) cache.delete(cacheKey); });
    }
    try {
      const rows = officialRows(await entry.pending, region, crop);
      return rows.length ? { kind: 'official', rows } : unavailable('no-records');
    } catch {
      return unavailable('feed-unavailable');
    }
  };
}
