export const crops = {
  tomato: { en: 'Tomato', te: 'టమాటా', api: 'Tomato', aliases: ['tomatoes', 'tomato', 'tamatar', 'టమాటా', 'టమాటో', 'టమోటా', 'టమోటో'] },
  onion: { en: 'Onion', te: 'ఉల్లిపాయ', api: 'Onion', aliases: ['onions', 'onion', 'pyaaz', 'ఉల్లిపాయ', 'ఉల్లిగడ్డ'] },
  chilli: { en: 'Green chilli', te: 'పచ్చి మిరప', api: 'Green Chilli', aliases: ['green chillies', 'green chilies', 'green chilli', 'green chili', 'పచ్చి మిరప', 'పచ్చి మిర్చి', 'పచ్చిమిరప'] },
};

export const regions = {
  warangal: { en: 'Warangal', te: 'వరంగల్', state: 'Telangana', districts: ['Warangal', 'Warangal (Urban)', 'Warangal (Rural)', 'Warangal Urban', 'Warangal Rural', 'Hanumakonda', 'Hanamkonda', 'Jangaon', 'Mahabubabad'], aliases: ['warangal', 'hanamkonda', 'hanumakonda', 'వరంగల్', 'హనుమకొండ', 'హన్మకొండ'] },
  hyderabad: { en: 'Hyderabad', te: 'హైదరాబాద్', state: 'Telangana', districts: ['Hyderabad', 'Ranga Reddy', 'Rangareddy', 'Medchal', 'Medchal-Malkajgiri'], aliases: ['hyderabad', 'హైదరాబాద్', 'హైదరాబాదు', 'హైద్రాబాద్'] },
  madanapalle: { en: 'Madanapalle', te: 'మదనపల్లె', state: 'Andhra Pradesh', districts: ['Chittoor', 'Chittor', 'Annamayya'], aliases: ['madanapalle', 'madanapalli', 'మదనపల్లె', 'మదనపల్లి'] },
};

export const sample = {
  en: 'I have 500 kilos of tomatoes in Warangal. A local trader offered ₹18 per kg.',
  te: 'వరంగల్‌లో నా దగ్గర 500 కిలోల టమాటాలు ఉన్నాయి. స్థానిక వ్యాపారి కిలోకి ₹18 ఇస్తానన్నాడు.',
};

export const snapshotURL = 'https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml';
export const officialSource = 'https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi';
export const demoDate = '2026-11-15';

const demoMarkets = {
  warangal: [['Enumamula', 'ఎనుమాముల', 700, 200], ['Hanamkonda', 'హనుమకొండ', 900, 200], ['Jangaon', 'జనగామ', 1300, 250]],
  hyderabad: [['Bowenpally', 'బోయిన్‌పల్లి', 600, 200], ['Gudimalkapur', 'గుడిమల్కాపూర్', 850, 250], ['L. B. Nagar', 'ఎల్. బి. నగర్', 1000, 200]],
  madanapalle: [['Madanapalle', 'మదనపల్లె', 500, 150], ['Punganur', 'పుంగనూరు', 750, 180], ['Palamaner', 'పలమనేరు', 1100, 200]],
};
const demoPrices = { tomato: [2400, 2250, 2550], onion: [1950, 2050, 2300], chilli: [4750, 5150, 4900] };

export function demoData(region, crop) {
  const markets = demoMarkets[region].map(([market, marketTe, transport, selling], index) => ({
    id: market, market, marketTe, district: '', state: regions[region].state,
    date: demoDate, variety: 'Local', grade: 'FAQ', paisePerQuintal: demoPrices[crop][index] * 100,
    transport: String(transport), selling: String(selling),
  }));
  return { kind: 'demo', reason: 'demo', rows: markets };
}

export function normalizeDigits(value) {
  return String(value).replace(/[౦-౯०-९]/gu, digit => String(digit.charCodeAt(0) % 16 - 6))
    .replace(/(?<![\d,])(?:\d{1,3}(?:[,\u202f]\d{3})+|\d{1,2}(?:[,\u202f]\d{2})*[,\u202f]\d{3})(?![\d,])/gu, number => number.replace(/[,\u202f]/gu, '')).trim();
}

const qtyUnits = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  quintal: 'q', quintals: 'q', qtl: 'q', q: 'q', tonne: 't', tonnes: 't',
  'metric ton': 't', 'metric tons': 't', 'కిలో': 'kg', 'కిలోలు': 'kg', 'కిలోల': 'kg', 'కిలోగ్రాములు': 'kg',
  'క్వింటాల్': 'q', 'క్వింటాళ్లు': 'q', 'క్వింటాళ్ల': 'q', 'క్వింటాలు': 'q',
  'టన్ను': 't', 'టన్నులు': 't', 'టన్నుల': 't',
};
const decimal = '(\\d+(?:\\.\\d+)?|\\.\\d+)';
const unitPattern = Object.keys(qtyUnits).sort((a, b) => b.length - a.length).join('|');
const edge = '(?![\\p{L}\\p{M}\\d])';
const leftEdge = '(?<![\\p{L}\\p{M}\\d.,+−–-])';

function mentioned(options, text) {
  const matches = Object.entries(options).filter(([, option]) => option.aliases.some(alias =>
    new RegExp('(?<![\\p{L}\\p{M}])' + alias + (/^[a-z]/.test(alias) ? edge : ''), 'u').test(text)));
  return matches.length === 1 ? matches[0][0] : '';
}

export function parseTranscript(raw) {
  const text = normalizeDigits(raw).toLowerCase()
    .replace(/\bhalf\s+(?:a\s+)?(?=tonnes?\b|quintals?\b)/gu, '0.5 ')
    .replace(/\ba\s+(?=tonne\b|quintal\b)/gu, '1 ')
    .replace(/అర\s*(?=టన్ను|క్వింటాల్)/gu, '0.5 ');
  const offerPatterns = [
    new RegExp('(?:₹\\s*|(?:rs\\.?|inr)\\s+)' + decimal + '\\s*(?:/|per\\s+|a\\s+)(?:\\s*)(' + unitPattern + ')' + edge, 'gu'),
    new RegExp(leftEdge + decimal + '\\s+(?:rupees?|రూపాయలు|రూపాయల|రూ\\.?)[\\s]*(?:/|per\\s+|a\\s+)(?:\\s*)(' + unitPattern + ')' + edge, 'gu'),
    new RegExp('(?<![\\p{L}\\p{M}])(కిలో|క్వింటాల్|టన్ను)\\s*(?:కి|కు)\\s*(?:₹|రూ\\.?)?\\s*' + decimal + edge, 'gu'),
    new RegExp('(?:₹\\s*|రూ\\.?\\s*)' + decimal + '\\s*(కిలో|క్వింటాల్|టన్ను)\\s*(?:కి|కు)' + edge, 'gu'),
    new RegExp('(?:offered|quoted|paying)\\s*(?:me\\s*)?' + decimal + '\\s*(?:/|per\\s+|a\\s+)(?:\\s*)(' + unitPattern + ')' + edge, 'gu'),
    new RegExp(leftEdge + decimal + '\\s*(?:రూపాయలు|రూపాయల|రూ\\.?)\\s*(కిలో|క్వింటాల్|టన్ను)\\s*(?:కి|కు)' + edge, 'gu'),
  ];
  const offers = new Map();
  const offerSpans = [];
  for (const [index, pattern] of offerPatterns.entries()) {
    for (const match of text.matchAll(pattern)) {
      const [amount, unit] = index === 2 ? [match[2], match[1]] : [match[1], match[2]];
      const key = amount + '/' + qtyUnits[unit];
      offers.set(key, [amount, qtyUnits[unit]]);
      offerSpans.push([match.index, match.index + match[0].length]);
    }
  }
  const qtyPattern = new RegExp(leftEdge + decimal + '\\s*(' + unitPattern + ')' + edge, 'gu');
  const quantities = new Map();
  for (const match of text.matchAll(qtyPattern)) {
    const prefix = text.slice(0, match.index);
    if (offerSpans.some(([start, end]) => match.index >= start && match.index < end) ||
        /(?:₹|\brs\.?|\binr|రూ\.?)\s*$/u.test(prefix) ||
        /(?:\d+[–−-]\s*|\d+\s+to\s+)$/u.test(prefix)) continue;
    quantities.set(match[1] + '/' + qtyUnits[match[2]], [match[1], qtyUnits[match[2]]]);
  }
  const [quantity = '', quantityUnit = 'kg'] = quantities.size === 1 ? quantities.values().next().value : [];
  const [offer = '', offerUnit = 'kg'] = offers.size === 1 ? offers.values().next().value : [];
  return { crop: mentioned(crops, text), region: mentioned(regions, text), quantity, quantityUnit, offer, offerUnit, localCosts: '0' };
}

export function applyTranscript(lot, previous, parsed) {
  const updated = { ...lot };
  for (const [field, unit] of [['crop'], ['region'], ['quantity', 'quantityUnit'], ['offer', 'offerUnit']]) {
    const same = parsed[field] === previous[field] && (!unit || parsed[unit] === previous[unit]);
    if (same || (!parsed[field] && lot[field] !== previous[field])) continue;
    updated[field] = parsed[field];
    if (unit) updated[unit] = parsed[unit];
  }
  return updated;
}

const unitGrams = { kg: 1000, q: 100000, t: 1000000 };
export const units = Object.keys(unitGrams);
export function fixed(value, places, max) {
  const raw = normalizeDigits(value);
  const regex = new RegExp('^(?:\\d+(?:\\.\\d{1,' + places + '})?|\\.\\d{1,' + places + '})$');
  if (!regex.test(raw) || Number(raw) > max) return null;
  return Math.round(Number(raw) * 10 ** places);
}

export function validateLot(lot) {
  const quantity = fixed(lot.quantity, 3, 100000);
  const quantityGrams = unitGrams[lot.quantityUnit] * quantity / 1000;
  const offer = fixed(lot.offer, 2, 1000000);
  const localCosts = fixed(lot.localCosts, 2, 100000000);
  return {
    crop: !Object.hasOwn(crops, lot.crop), region: !Object.hasOwn(regions, lot.region),
    quantity: !Number.isSafeInteger(quantityGrams) || quantityGrams < 1 || quantityGrams > 1000000000,
    offer: !Object.hasOwn(unitGrams, lot.offerUnit) || offer === null || offer === 0,
    localCosts: localCosts === null,
  };
}

function grossPaise(price, grams, priceUnitGrams) {
  const denominator = BigInt(priceUnitGrams);
  return Number((BigInt(price) * BigInt(grams) + denominator / 2n) / denominator);
}

export function calculateLocal(lot) {
  if (Object.values(validateLot(lot)).some(Boolean)) throw new RangeError('Invalid lot');
  const grams = unitGrams[lot.quantityUnit] * fixed(lot.quantity, 3, 100000) / 1000;
  const gross = grossPaise(fixed(lot.offer, 2, 1000000), grams, unitGrams[lot.offerUnit]);
  const cost = fixed(lot.localCosts, 2, 100000000);
  return { grams, gross, cost, net: gross - cost };
}

export function estimateMarket(row, grams, transport, selling, localNet) {
  const travelCost = fixed(transport, 2, 100000000);
  const sellingCost = fixed(selling, 2, 100000000);
  const gross = grossPaise(row.paisePerQuintal, grams, unitGrams.q);
  const complete = travelCost !== null && sellingCost !== null;
  const net = complete ? gross - travelCost - sellingCost : null;
  return { gross, travelCost, sellingCost, net, difference: complete ? net - localNet : null };
}

export function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.variety.toLowerCase(), row.grade.toLowerCase()]);
    if (!groups.has(key) || row.date > groups.get(key).date) {
      groups.set(key, { key, date: row.date, variety: row.variety, grade: row.grade, rows: [] });
    }
    const group = groups.get(key);
    if (row.date === group.date) group.rows.push(row);
  }
  return [...groups.values()].sort((a, b) => b.rows.length - a.rows.length || b.date.localeCompare(a.date));
}
