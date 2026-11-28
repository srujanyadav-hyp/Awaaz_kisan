import { open, readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { distanceKm, nearbyStates, placeQuery } from './public/nearby.mjs';

const placeFile = new URL('./data/india-places.pack', import.meta.url);
const indexFile = new URL('./data/india-places-index.json', import.meta.url);
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const administrativeName = name => normalize(name.replace(/\p{Script=Latin}+/gu, word =>
  word.normalize('NFD').replace(/\p{M}/gu, '')))
  .replace(/^(?:district|state|division)(?: of)? /u, '').replace(/\s+(?:district|state|division|జిల్లా|రాష్ట్రం)$/u, '');
const stateNames = nearbyStates.map(normalize);
const buckets = new Map();
let offsets;

function hash(name) {
  let value = 0;
  for (const character of name) value = (value * 31 + character.codePointAt(0)) % 128;
  return value;
}

async function loadBucket(id) {
  offsets ??= await readFile(indexFile, 'utf8').then(JSON.parse);
  const [position, size] = offsets[id];
  const file = await open(placeFile, 'r');
  try {
    const buffer = Buffer.alloc(size);
    for (let start = 0; start < size;) {
      const { bytesRead } = await file.read(buffer, start, size - start, position + start);
      if (bytesRead === 0) throw Error('Incomplete place index');
      start += bytesRead;
    }
    return JSON.parse(gunzipSync(buffer));
  } finally {
    await file.close();
  }
}

async function records(name) {
  const id = hash(name);
  if (!buckets.has(id)) {
    if (buckets.size === 6) buckets.delete(buckets.keys().next().value);
    const load = loadBucket(id);
    buckets.set(id, load);
    load.catch(() => { if (buckets.get(id) === load) buckets.delete(id); });
  }
  const data = await buckets.get(id);
  return Object.hasOwn(data, name) ? data[name] : [];
}

function choosePlaces(name, matches) {
  const exactSettlements = matches.filter(([label, , , , , , feature]) =>
    normalize(label) === name && feature.startsWith('P'));
  matches.sort((a, b) => Number(b[6].startsWith('P')) - Number(a[6].startsWith('P')) || b[5] - a[5]);
  const picked = [];
  for (const [label, district, state, latitude, longitude, _population, feature] of matches) {
    if (feature === 'ADM1') continue;
    // Prefer an exact city name to a nearby neighbourhood using it as an alias.
    if (normalize(label) !== name && exactSettlements.some(([, exactDistrict, exactState, exactLat, exactLon]) =>
      district === exactDistrict && state === exactState &&
      distanceKm({ latitude, longitude }, { latitude: exactLat, longitude: exactLon }) <= 15)) continue;
    if (picked.some(point => point.state === state &&
        Math.abs(point.latitude - latitude) < 0.025 && Math.abs(point.longitude - longitude) < 0.025)) continue;
    if (feature.startsWith('ADM') && picked.some(point => point.state === state &&
        [district, state].some(item => administrativeName(item) === name))) continue;
    picked.push({ label, district, state, latitude, longitude, approximate: true });
    if (picked.length === 6) break;
  }
  return picked;
}

async function qualifiedPlaces(parts) {
  const queries = await Promise.all(parts.map(async part => {
    const name = normalize(part);
    const qualifier = administrativeName(part);
    const matches = await records(name);
    const administrative = (name === qualifier ? matches : await records(qualifier))
      .filter(record => ['ADM1', 'ADM2'].includes(record[6]));
    return { name, qualifier, matches, administrative };
  }));
  const places = new Map();
  for (const query of queries) {
    const matches = query.matches.filter(([, district, state]) => queries.every(other =>
      other === query || [district, state].some(value => administrativeName(value) === other.qualifier) ||
      other.administrative.some(([, areaDistrict, areaState, , , , feature]) =>
        state && state === areaState && (feature === 'ADM1' ||
          (district && administrativeName(district) === administrativeName(areaDistrict))))));
    for (const place of choosePlaces(query.name, matches)) {
      places.set(JSON.stringify([place.label, place.latitude, place.longitude]), place);
    }
  }
  return [...places.values()].slice(0, 6);
}

export async function findIndiaPlaces(text) {
  const parts = placeQuery(text).split(/[,/]+|\s+in\s+/iu).filter(part => normalize(part));
  if (parts.length > 1) return qualifiedPlaces(parts);
  const name = normalize(parts[0] ?? '');
  if (!name) return [];
  const exact = choosePlaces(name, [...await records(name)]);
  if (exact.length) return exact;
  for (const state of stateNames) {
    if (name.startsWith(state + ' ')) return qualifiedPlaces([state, name.slice(state.length + 1)]);
    if (name.endsWith(' ' + state)) return qualifiedPlaces([name.slice(0, -state.length - 1), state]);
  }
  return [];
}
