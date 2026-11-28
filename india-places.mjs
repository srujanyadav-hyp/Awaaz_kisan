import { open, readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const placeFile = new URL('./data/india-places.pack', import.meta.url);
const indexFile = new URL('./data/india-places-index.json', import.meta.url);
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const administrativeName = name => normalize(name.replace(/\p{Script=Latin}+/gu, word =>
  word.normalize('NFD').replace(/\p{M}/gu, '')))
  .replace(/^(?:district|state|division) /u, '').replace(/\s+(?:district|state|division|జిల్లా|రాష్ట్రం)$/u, '');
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

export async function findIndiaPlaces(text) {
  const spoken = text.trim().replace(/^(?:(?:my (?:town|village) is|i (?:live|am|stay) (?:near|in|at|from)|i['’]m (?:near|in|at|from)|near|in|at|from)\s+)/iu, '')
    .replace(/\s+(?:దగ్గర(?: ఉన్నాను)?|లో ఉన్నాను)$/u, '');
  const [head, ...suffixes] = spoken.split(/[,/]+|\s+in\s+/iu);
  const name = normalize(head);
  if (!name) return [];
  const qualifiers = suffixes.map(administrativeName).filter(Boolean);
  const matches = (await records(name)).filter(([, district, state]) =>
    qualifiers.every(qualifier => [district, state].some(item => administrativeName(item) === qualifier)));
  matches.sort((a, b) => Number(b[6].startsWith('P')) - Number(a[6].startsWith('P')) || b[5] - a[5]);
  const picked = [];
  for (const [label, district, state, latitude, longitude, _population, feature] of matches) {
    if (picked.some(point => point.state === state &&
        Math.abs(point.latitude - latitude) < 0.025 && Math.abs(point.longitude - longitude) < 0.025)) continue;
    if (feature.startsWith('ADM') && picked.some(point => point.state === state &&
        [district, state].some(item => administrativeName(item) === name))) continue;
    picked.push({ label, district, state, latitude, longitude, approximate: true });
    if (picked.length === 6) break;
  }
  return picked;
}
