import { open, readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { administrativePlaceName, distanceKm, foldLatinPlaceName, nearbyStates, normalizePlaceName, placeQuery } from './public/nearby.mjs';

const placeFile = new URL('./data/india-places.pack', import.meta.url);
const indexFile = new URL('./data/india-places-index.json', import.meta.url);
const searchKeysFile = new URL('./data/india-place-search-keys.txt.gz', import.meta.url);
const stateNames = [...nearbyStates.map(normalizePlaceName), 'chhattisgarh', 'uttarakhand', 'uttaranchal',
  'orissa', 'pondicherry', 'andaman and nicobar islands', 'ladakh', 'lakshadweep'];
const statePattern = new RegExp('(?:^|(?<= ))(' + stateNames.sort((a, b) => b.length - a.length).join('|') + ')(?= |$)', 'gu');
const areaMarker = /^(?:district|state|division)\b| (?:district|state|division|జిల్లా|రాష్ట్రం|जिला|ज़िला|जिल्हा|राज्य)$/u;
const stateMarker = /^state\b| (?:state|రాష్ట్రం|राज्य)$/u;
const stateKeys = new Set(stateNames.map(administrativePlaceName));
const maxPlaces = 6;
const buckets = new Map();
let offsets;
let searchKeys;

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
  const hasSettlement = matches.some(record => record[6].startsWith('P'));
  const exactSettlements = matches.filter(([label, , , , , , feature]) =>
    foldLatinPlaceName(label) === name && feature.startsWith('P'));
  matches.sort((a, b) => Number(b[6].startsWith('P')) - Number(a[6].startsWith('P')) || b[5] - a[5]);
  const picked = [];
  for (const [label, district, state, latitude, longitude, _population, feature] of matches) {
    if (feature === 'ADM1' || hasSettlement && feature.startsWith('ADM')) continue;
    // Prefer an exact city name to a nearby neighbourhood using it as an alias.
    if (foldLatinPlaceName(label) !== name && exactSettlements.some(([, exactDistrict, exactState, exactLat, exactLon]) =>
      district === exactDistrict && state === exactState &&
      distanceKm({ latitude, longitude }, { latitude: exactLat, longitude: exactLon }) <= 15)) continue;
    if (picked.some(point => point.state === state &&
        Math.abs(point.latitude - latitude) < 0.025 && Math.abs(point.longitude - longitude) < 0.025)) continue;
    if (feature.startsWith('ADM') && picked.some(point => point.state === state &&
        [district, state].some(item => administrativePlaceName(item) === name))) continue;
    picked.push({ label, district, state, latitude, longitude, approximate: true });
    if (picked.length === maxPlaces) break;
  }
  return picked;
}

async function describe(part) {
  const folded = foldLatinPlaceName(part);
  const qualifier = administrativePlaceName(part);
  const marked = areaMarker.test(part);
  const markedState = stateMarker.test(part);
  const exact = await records(part);
  const aliases = exact.length || folded === part ? exact : await records(folded);
  const joined = folded.replaceAll(' ', '');
  const matches = aliases.length || joined === folded ? aliases : await records(joined);
  const areas = (qualifier === folded ? matches : await records(qualifier))
    .filter(record => ['ADM1', 'ADM2'].includes(record[6]));
  return { name: folded, qualifier, matches, areas, marked,
    stateOnly: markedState || !marked && (stateKeys.has(qualifier) || areas.some(record => record[6] === 'ADM1')),
  };
}

function fitsArea(record, context) {
  const [, district, state] = record;
  const districtKey = administrativePlaceName(district);
  const stateKey = administrativePlaceName(state);
  if (!context.qualifier) return false;
  if (context.stateOnly) {
    return !!stateKey && (stateKey === context.qualifier || context.areas.some(area =>
      area[6] === 'ADM1' && administrativePlaceName(area[2]) === stateKey));
  }
  return !!districtKey && (districtKey === context.qualifier || context.areas.some(area =>
    area[6] === 'ADM2' && administrativePlaceName(area[2]) === stateKey && administrativePlaceName(area[1]) === districtKey));
}

function alternativeLayouts(parts) {
  const separated = parts.flatMap(part => stateKeys.has(administrativePlaceName(part)) ? [part] :
    part.split(statePattern).map(piece => piece.trim()).filter(Boolean));
  const layouts = [separated];
  const hasState = separated.some(part => stateKeys.has(administrativePlaceName(part)));
  for (const [index, part] of separated.entries()) {
    if (stateKeys.has(administrativePlaceName(part))) continue;
    const words = part.split(' ');
    const hasMarker = words.some(word => /^(?:district|division|జిల్లా|जिला|ज़िला|जिल्हा)$/u.test(word));
    if (!hasState && !hasMarker) continue;
    for (let cut = 1; cut < words.length; cut++) {
      const left = words.slice(0, cut).join(' ');
      const right = words.slice(cut).join(' ');
      if (hasMarker && !areaMarker.test(left) && !areaMarker.test(right)) continue;
      if ([left, right].some(piece => /^(?:district|division|state|జిల్లా|जिला|ज़िला|जिल्हा)$/u.test(piece))) continue;
      layouts.push([...separated.slice(0, index), left, right, ...separated.slice(index + 1)]);
    }
  }
  return layouts;
}

function oneEditApart(a, b) {
  if (a.length > b.length) [a, b] = [b, a];
  if (b.length - a.length > 1) return false;
  let index = 0;
  while (index < a.length && a[index] === b[index]) index++;
  if (a.length !== b.length) return a.slice(index) === b.slice(index + 1);
  if (index === a.length || a.slice(index + 1) === b.slice(index + 1)) return true;
  return a[index] === b[index + 1] && a[index + 1] === b[index] && a.slice(index + 2) === b.slice(index + 2);
}

function fitsMisspelledArea(record, context) {
  if (!context.marked || context.areas.length || stateKeys.has(context.qualifier)) return false;
  const area = administrativePlaceName(record[context.stateOnly ? 2 : 1]).replaceAll(' ', '');
  const spoken = context.qualifier.replaceAll(' ', '');
  return /^[a-z]{5,64}$/u.test(area) && /^[a-z]{5,64}$/u.test(spoken) && oneEditApart(area, spoken);
}

function anchors(name, length = name.length) {
  return ['start:' + length + ':' + name.slice(0, 2), 'end:' + length + ':' + name.slice(-2)];
}

async function loadSearchKeys() {
  const index = new Map();
  const keys = gunzipSync(await readFile(searchKeysFile)).toString().trimEnd().split('\n');
  for (const key of keys) {
    const compact = foldLatinPlaceName(key).replaceAll(' ', '');
    const entry = { key, compact };
    for (const anchor of anchors(compact)) {
      if (!index.has(anchor)) index.set(anchor, []);
      index.get(anchor).push(entry);
    }
  }
  return index;
}

async function similarNames(name) {
  const compact = name.replaceAll(' ', '');
  if (!/^[a-z]{5,64}$/u.test(compact)) return [];
  if (!searchKeys) {
    searchKeys = loadSearchKeys().catch(error => { searchKeys = undefined; throw error; });
  }
  const index = await searchKeys;
  const candidates = new Set();
  // With one edit and at least five letters, one of the two-letter edges survives.
  for (const length of [compact.length, compact.length - 1, compact.length + 1]) {
    for (const anchor of anchors(compact, length)) {
      for (const entry of index.get(anchor) ?? []) {
        if (oneEditApart(compact, entry.compact)) candidates.add(entry);
      }
    }
  }
  return [...candidates].sort((a, b) =>
    Number(b.compact === compact) - Number(a.compact === compact) ||
    b.compact.length - a.compact.length || a.key.localeCompare(b.key, 'en')
  ).map(entry => entry.key);
}

function addPlaces(target, places, suggested = false) {
  for (const place of places) {
    const key = JSON.stringify([place.label, place.latitude, place.longitude]);
    if (!target.has(key)) target.set(key, suggested ? { ...place, suggested: true } : place);
  }
}

async function searchLayout(queries, suggestions) {
  const places = new Map();
  const hasDistrictAndState = queries.some(query => query.stateOnly) &&
    queries.some(query => !query.stateOnly && query.areas.some(area => area[6] === 'ADM2'));
  for (const [index, query] of queries.entries()) {
    if (query.marked || queries.length > 1 && query.stateOnly) continue;
    const relevant = matches => matches.filter(record => queries.every((other, otherIndex) =>
      otherIndex === index || fitsArea(record, other) || suggestions && fitsMisspelledArea(record, other)));
    const matched = relevant(query.matches);
    if (!suggestions || matched.length) {
      addPlaces(places, choosePlaces(query.name, matched), suggestions);
      continue;
    }
    // If the name exists elsewhere, suggest a spelling only inside a verified district and state.
    if (query.matches.length && !hasDistrictAndState) continue;
    for (const key of await similarNames(query.name)) {
      const matches = relevant(await records(key)).filter(record => record[6].startsWith('P'));
      addPlaces(places, choosePlaces(foldLatinPlaceName(key), matches), true);
      if (places.size >= maxPlaces) break;
    }
  }
  return [...places.values()].slice(0, maxPlaces);
}

export async function findIndiaPlaces(text, { suggestions = true } = {}) {
  const parts = placeQuery(text).split(/[,/;|]+|\s+in\s+/iu).map(normalizePlaceName).filter(part => part && part !== 'india');
  if (!parts.length) return [];
  const descriptions = new Map();
  const query = parts => Promise.all(parts.map(part => {
    if (!descriptions.has(part)) descriptions.set(part, describe(part));
    return descriptions.get(part);
  }));
  const original = await query(parts);
  const exact = await searchLayout(original, false);
  if (exact.length) return exact;
  const layouts = await Promise.all(alternativeLayouts(parts).map(query));
  const matches = new Map();
  for (const layout of layouts) addPlaces(matches, await searchLayout(layout, false));
  if (matches.size || !suggestions) return [...matches.values()].slice(0, maxPlaces);
  for (const layout of [original, ...layouts]) {
    addPlaces(matches, await searchLayout(layout, true), true);
    if (matches.size >= maxPlaces) break;
  }
  return [...matches.values()].slice(0, maxPlaces);
}
