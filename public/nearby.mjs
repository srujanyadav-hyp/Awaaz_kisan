import { cleanTranscript } from './domain.mjs';

export const nearbyStates = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chattisgarh',
  'Dadra and Nagar Haveli', 'Daman and Diu', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra',
  'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'NCT of Delhi', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttrakhand', 'West Bengal',
];

const placeAliases = new Map([
  ['madanapalle', 'madanapalli'], ['మదనపల్లె', 'madanapalli'], ['మదనపల్లి', 'madanapalli'],
  ['hyderabad', 'hyderabadfv'], ['హైదరాబాద్', 'hyderabadfv'], ['హైదరాబాదు', 'hyderabadfv'],
  ['వరంగల్', 'warangal'], ['పుంగనూరు', 'punganur'], ['కలికిరి', 'kalikiri'],
  ['వాయల్పాడు', 'vayalapadu'], ['పలమనేరు', 'palamaner'], ['చేవెళ్ల', 'chevella'],
  ['జనగామ', 'jangaon'], ['మహబూబాబాద్', 'mahabubabad'], ['తిరుపతి', 'tirupathi'],
]);
const marketAliases = new Map([
  ['andhrapradesh/madanapalle', 'madanapalli'],
  ['telangana/mehndipatnamrythubazar', 'rythubazarmehdipatnam'],
]);
const townOrigins = new Map([
  ['hyderabadfv', { label: 'Hyderabad', latitude: 17.385044, longitude: 78.486671, state: 'Telangana', district: 'Hyderabad' }],
  ['warangal', { label: 'Warangal', latitude: 17.968901, longitude: 79.594054, state: 'Telangana', district: 'Warangal' }],
]);
const districtAliases = new Map([['chittor', 'chittoor'], ['ananthapur', 'anantapur']]);
const directoryStateNames = new Map([['Keralam', 'Kerala'], ['Pondicherry', 'Puducherry'], ['Uttarakhand', 'Uttrakhand']]);
const localNames = new Map([
  ['nandyal', 'నంద్యాల'], ['guntur', 'గుంటూరు'],
  ['madanapalli', 'మదనపల్లె'], ['hyderabadfv', 'హైదరాబాద్'], ['warangal', 'వరంగల్'],
  ['punganur', 'పుంగనూరు'], ['kalikiri', 'కలికిరి'], ['vayalapadu', 'వాయల్పాడు'],
  ['palamaner', 'పలమనేరు'], ['chevella', 'చేవెళ్ల'], ['jangaon', 'జనగామ'],
  ['mulakalacheruvu', 'ములకలచెరువు'], ['kuppam', 'కుప్పం'],
  ['saroornagarrbz', 'సరూర్‌నగర్'], ['vanasthalipuramrbz', 'వనస్థలిపురం'],
  ['rythubazarmehdipatnam', 'మెహదీపట్నం'],
  ['visakhapatnam', 'విశాఖపట్నం'], ['narasaraopet', 'నరసరావుపేట'], ['pattikonda', 'పత్తికొండ'],
]);
const key = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const marketKey = row => key(row.state) + '/' + key(String(row.market).trim().replace(/\s+apmc$/iu, ''));
const radians = degrees => degrees * Math.PI / 180;

export function teluguPlaceLabel(label) {
  const name = key(label?.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1'));
  return localNames.get(placeAliases.get(name) || name);
}

export function normalizePlaceName(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function foldLatinPlaceName(value) {
  return normalizePlaceName(String(value ?? '').normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1'));
}

const areaAliases = new Map([
  ['nasik', 'nashik'], ['orissa', 'odisha'], ['pondicherry', 'puducherry'],
  ['uttrakhand', 'uttarakhand'], ['uttaranchal', 'uttarakhand'], ['chattisgarh', 'chhattisgarh'],
  ['nct of delhi', 'delhi'],
]);

export function administrativePlaceName(value) {
  const area = foldLatinPlaceName(value)
    .replace(/^(?:district|state|division)(?: of)? /u, '')
    .replace(/\s+(?:district|state|division|జిల్లా|రాష్ట్రం|जिला|ज़िला|जिल्हा|राज्य)$/u, '');
  return areaAliases.get(area) || area;
}

export function placeQuery(value) {
  return cleanTranscript(value).replace(/[.!?,]+$/u, '')
    .replace(/^(?:(?:my (?:town|village) is|i (?:live|am|stay|come) (?:near|in|at|from)|i['’]m (?:near|in|at|from)|near|in|at|from)\s+)/iu, '')
    .replace(/^(?:నేను|మాది|మా ఊరు|నా ఊరు|మా గ్రామం|మా ప్రాంతం)\s+/u, '')
    .replace(/\s+(?:దగ్గర|సమీపంలో)(?:\s+(?:ఉన్నాను|ఉంటాను|ఉంది))?$/u, '')
    .replace(/(?:లో|నుంచి|నుండి)\s+(?:ఉన్నాను|ఉంటాను|ఉంది)$/u, '').trim();
}

export function distanceKm(a, b) {
  const latA = radians(a.latitude);
  const latB = radians(b.latitude);
  const halfLat = Math.sin((latB - latA) / 2);
  const halfLon = Math.sin(radians(b.longitude - a.longitude) / 2);
  const chord = halfLat ** 2 + Math.cos(latA) * Math.cos(latB) * halfLon ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(chord, 1)));
}

export function makeLocationIndex(records, directory = null) {
  const points = records.map(([state, district, name, latitude, longitude, approximate = false]) =>
    ({ state, district, name, latitude, longitude, approximate }));
  const byName = new Map();
  const byStateAndName = new Map();
  for (const point of points) {
    const name = key(point.name);
    const stateAndName = key(point.state) + '/' + name;
    for (const [map, id] of [[byName, name], [byStateAndName, stateAndName]]) {
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(point);
    }
  }

  function resolvePlace(text) {
    const raw = placeQuery(text);
    const parts = raw.split(/[,/]+/u).map(part => part.trim()).filter(Boolean);
    const name = placeAliases.get(key(parts[0])) || key(parts[0]);
    const town = townOrigins.get(name);
    const candidates = (town ? [town] : byName.get(name) || []).filter(point =>
      parts.slice(1).every(part => [point.district, point.state].some(value => key(value) === key(part))));
    if (candidates.length !== 1) return null;
    const point = candidates[0];
    return { ...point, label: name === 'hyderabadfv' ? 'Hyderabad' : name === 'madanapalli' ? 'Madanapalle' : point.label || point.name,
      labelTe: localNames.get(name), approximate: true };
  }

  function matchMarket(row) {
    const stateAndName = marketKey(row);
    const alias = marketAliases.get(stateAndName);
    const candidates = byStateAndName.get(alias ? key(row.state) + '/' + alias : stateAndName) || [];
    const district = value => districtAliases.get(key(value)) || key(value);
    const exact = candidates.filter(point => district(point.district) === district(row.district));
    if (exact.length === 1) return exact[0];
    return candidates.length === 1 && !candidates[0].approximate ? candidates[0] : null;
  }

  const registered = directory?.map(([id, listedState, district, market]) => {
    const state = directoryStateNames.get(listedState) || listedState;
    const point = matchMarket({ state, district, market });
    return point && { id, state, district, market, marketTe: localNames.get(key(point.name)), point };
  }).filter(Boolean);

  return {
    resolvePlace,
    nearbyMarkets(origin) {
      return registered?.flatMap(({ point, ...market }) => {
        const distance = distanceKm(origin, point);
        return distance <= 100 ? [{ ...market, distanceKm: distance, approximateMarket: point.approximate }] : [];
      }).sort((a, b) => a.distanceKm - b.distanceKm) ?? null;
    },
    statesNear(origin, radius = 100) {
      return [...new Set(points.filter(point => distanceKm(origin, point) <= radius).map(point => point.state))];
    },
    nearbyRows(rows, origin, radius) {
      return rows.flatMap(row => {
        const point = matchMarket(row);
        const distance = point && distanceKm(origin, point);
        if (distance === null || distance > radius) return [];
        const place = key(point.name);
        return [{ ...row, distanceKm: distance, approximateMarket: point.approximate, marketTe: row.marketTe || localNames.get(place),
          marketAlias: place === 'madanapalli' ? 'Madanapalle' : point.name }];
      }).sort((a, b) => b.paisePerQuintal - a.paisePerQuintal || b.date.localeCompare(a.date) || a.distanceKm - b.distanceKm);
    },
  };
}

export async function searchIndiaPlaces(text, request = fetch) {
  const response = await request('/api/places?' + new URLSearchParams({ q: text, suggestions: '1' }));
  if (!response.ok) throw Error('India place search unavailable');
  return response.json();
}

export async function fetchLocationIndex(request = fetch) {
  const [response, directory] = await Promise.all([
    request('/market-locations.json', { cache: 'no-cache' }),
    request('/market-directory.json', { cache: 'no-cache' })
      .then(async response => response.ok ? (await response.json()).markets : null)
      .catch(() => null),
  ]);
  if (!response.ok) throw Error('Market locations unavailable');
  return makeLocationIndex(await response.json(), Array.isArray(directory) ? directory : null);
}

export function requestDeviceLocation(geolocation = globalThis.navigator?.geolocation) {
  if (!geolocation) return Promise.resolve(null);
  return new Promise(resolve => {
    const timeout = setTimeout(() => resolve(null), 8500);
    const finish = point => { clearTimeout(timeout); resolve(point); };
    try {
      geolocation.getCurrentPosition(({ coords }) => {
        const { latitude, longitude, accuracy } = coords;
        const valid = Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
          Number.isFinite(longitude) && Math.abs(longitude) <= 180 &&
          Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 10000;
        finish(valid ? { latitude, longitude, approximate: accuracy > 1000 } : null);
      }, () => finish(null), { timeout: 6500, maximumAge: 300000, enableHighAccuracy: false });
    } catch { finish(null); }
  });
}

export async function fetchNearbyPrices(crop, origin, index, signal, request = fetch, markets = index.nearbyMarkets(origin)) {
  const states = new Set(markets ? markets.map(market => market.state) : index.statesNear(origin));
  if (!markets && nearbyStates.includes(origin.state)) states.add(origin.state);
  if (!states.size) return { kind: 'unavailable', reason: 'outside-coverage', rows: [] };
  const responses = await Promise.all([...states].map(async state => {
    try {
      const query = new URLSearchParams({ crop, state, source: 'government' });
      const response = await request('/api/prices?' + query, { signal, cache: 'no-store' });
      if (!response.ok) return { kind: 'unavailable', reason: 'feed-unavailable', rows: [] };
      const data = await response.json();
      if (['official', 'cached', 'unavailable'].includes(data.kind) && Array.isArray(data.rows)) return data;
    } catch { /* Other covered states may still have reports. */ }
    return { kind: 'unavailable', reason: 'feed-unavailable', rows: [] };
  }));
  const available = responses.filter(response => ['official', 'cached'].includes(response.kind));
  const failed = responses.filter(response => ['feed-unavailable', 'not-configured'].includes(response.reason));
  const checkedAt = responses.map(response => response.checkedAt).filter(Boolean).sort().at(-1);
  const timing = checkedAt ? { checkedAt } : {};
  const reports = available.flatMap(response =>
    response.rows.map(row => ({ ...row, cached: response.kind === 'cached' })));
  const allowed = markets && new Set(markets.map(marketKey));
  const mapped = index.nearbyRows(allowed ? reports.filter(row => allowed.has(marketKey(row))) : reports, origin, Infinity);
  const rows = mapped.filter(row => row.distanceKm <= 100);
  if (!rows.length) {
    let reason = 'no-records';
    if (responses.every(response => response.reason === 'unverified-price-unit')) reason = 'unverified-price-unit';
    else if (failed.length === states.size) reason = failed[0].reason;
    else if (available.some(response => response.kind === 'cached')) reason = 'partial-feed';
    else if (markets) reason = failed.length ? 'partial-feed' : 'no-nearby-reports';
    else if (reports.length > mapped.length) reason = 'unmapped-reports';
    else if (mapped.length) reason = 'outside-radius';
    else if (failed.length) reason = 'partial-feed';
    return { kind: 'unavailable', reason, rows: [], partial: failed.length > 0, ...timing };
  }
  return { kind: rows.every(row => row.cached) ? 'cached' : 'official', rows, partial: failed.length > 0, ...timing };
}
