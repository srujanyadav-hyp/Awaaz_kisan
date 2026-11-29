import { commodityCatalog } from './commodity-catalog.mjs';
import { cropNames } from './crop-names.mjs';

const commonCrops = {
  tomato: { en: 'Tomato', te: 'టమాటా', api: 'Tomato', aliases: ['tomatoes', 'tomato', 'tamatar', 'tamata', 'tamotalu', 'టమాటా', 'టమాటో', 'టమోటా', 'టమోటో'] },
  onion: { en: 'Onion', te: 'ఉల్లిపాయ', api: 'Onion', aliases: ['onions', 'onion', 'pyaaz', 'ullipaya', 'ullipayalu', 'ఉల్లిపాయ', 'ఉల్లిగడ్డ'] },
  chilli: { en: 'Green chilli', te: 'పచ్చి మిరప', api: 'Green Chilli', aliases: ['green chillies', 'green chilies', 'green chilli', 'green chili', 'pachi mirapa', 'pachi mirchi', 'పచ్చి మిరప', 'పచ్చి మిర్చి', 'పచ్చిమిరప'] },
  potato: { en: 'Potato', te: 'బంగాళాదుంప', api: 'Potato', aliases: ['potato', 'potatoes', 'aloo', 'bangaladumpa', 'బంగాళాదుంప', 'ఆలుగడ్డ'] },
  carrot: { en: 'Carrot', te: 'క్యారెట్', api: 'Carrot', aliases: ['carrot', 'carrots', 'gajar', 'gaajar', 'క్యారెట్', 'కారెట్', 'గాజర్'] },
  brinjal: { en: 'Brinjal', te: 'వంకాయ', api: 'Brinjal', aliases: ['brinjal', 'eggplant', 'vankaya', 'వంకాయ'] },
  okra: { en: 'Okra', te: 'బెండకాయ', api: 'Bhindi(Ladies Finger)', aliases: ['okra', 'bhindi', 'ladies finger', 'bendakaya', 'బెండకాయ'] },
  cabbage: { en: 'Cabbage', te: 'క్యాబేజీ', api: 'Cabbage', aliases: ['cabbage', 'క్యాబేజీ', 'క్యాబేజి', 'క్యాబేజ'] },
  cauliflower: { en: 'Cauliflower', te: 'కాలీఫ్లవర్', api: 'Cauliflower', aliases: ['cauliflower', 'కాలీఫ్లవర్', 'కాలిఫ్లవర్'] },
  banana: { en: 'Banana', te: 'అరటిపండు', api: 'Banana', aliases: ['banana', 'bananas', 'arati pandu', 'అరటిపండు', 'అరటి'] },
  groundnut: { en: 'Groundnut', te: 'వేరుశెనగ', api: 'Groundnut', aliases: ['groundnut', 'groundnuts', 'peanut', 'peanuts', 'verusenaga', 'వేరుశెనగ', 'వేరుశనగ', 'పల్లీలు'] },
  maize: { en: 'Maize', te: 'మొక్కజొన్న', api: 'Maize', aliases: ['maize', 'corn', 'mokkajonna', 'మొక్కజొన్న', 'మక్కజొన్న'] },
  paddy: { en: 'Common paddy', te: 'వరి', api: 'Paddy(Dhan)(Common)', aliases: ['paddy', 'common paddy', 'dhan', 'vari', 'vadlu', 'వరి', 'వడ్లు', 'ధాన్యం',
    'unmilled rice', 'un-milled rice', 'unhulled rice', 'un-hulled rice', 'unhusked rice', 'un-husked rice', 'rough rice', 'rice with the husk', 'rice with husk', 'rice paddy', 'paddy rice'] },
  chickpea: { en: 'Chickpea', te: 'శనగలు', api: 'Bengal Gram(Gram)(Whole)', aliases: ['chickpea', 'chickpeas', 'bengal gram', 'chana', 'senagalu', 'శనగలు', 'సెనగలు'] },
  moong: { en: 'Green gram', te: 'పెసలు', api: 'Green Gram (Moong)(Whole)', aliases: ['green gram', 'moong', 'mung bean', 'mung beans', 'pesalu', 'పెసలు'] },
  cotton: { en: 'Cotton', te: 'పత్తి', api: 'Cotton', aliases: ['cotton', 'pathi', 'పత్తి'] },
  'crop-3': { en: 'Milled rice', te: 'బియ్యం', api: 'Rice', aliases: ['milled rice', 'hulled rice', 'dehusked rice', 'polished rice',
    'rice without the husk', 'rice without husk', 'rice with no husk', 'rice with the husk off', 'rice with husk off',
    'rice with the husk removed', 'rice with husk removed'] },
  'crop-343': { en: 'Basmati paddy', te: 'బాస్మతి వడ్లు', api: 'Paddy(Dhan)(Basmati)', aliases: ['basmati paddy', 'బాస్మతి వడ్లు', 'బాస్మతి వరి'] },
  'crop-620': { en: 'Grade A paddy', te: 'గ్రేడ్ ఏ వడ్లు', api: 'Paddy(Fine/Superfine/Grade A)', aliases: ['grade a paddy', 'grade a rice with husk', 'fine paddy', 'superfine paddy', 'గ్రేడ్ ఏ వడ్లు', 'గ్రేడ్ ఏ వరి'] },
  'crop-569': { en: 'Basmati rice', te: 'బాస్మతి బియ్యం', api: 'Basmati Rice', aliases: ['basmati milled rice', 'బాస్మతి బియ్యం'] },
};

const commodityKey = name => name.toLowerCase().replace(/[^a-z0-9]/gu, '');
const existingCrops = new Map(Object.entries(commonCrops).map(([id, crop]) => [commodityKey(crop.api), id]));
const catalogCrops = Object.fromEntries(commodityCatalog.map(([id, name, api, priceUnit]) => {
  const key = existingCrops.get(commodityKey(api)) || 'crop-' + id;
  const common = commonCrops[key];
  const names = cropNames[id] || [];
  return [key, { en: common?.en || name, te: common?.te || names[0] || name,
    api, priceUnit, aliases: [...new Set([name, api, ...(common?.aliases || []), ...names])] }];
}));
export const crops = Object.freeze({ ...commonCrops, ...catalogCrops });

export const regions = {
  warangal: { en: 'Warangal', te: 'వరంగల్', state: 'Telangana', districts: ['Warangal', 'Warangal (Urban)', 'Warangal (Rural)', 'Warangal Urban', 'Warangal Rural', 'Hanumakonda', 'Hanamkonda', 'Jangaon', 'Mahabubabad'], aliases: ['warangal', 'hanamkonda', 'hanumakonda', 'వరంగల్', 'హనుమకొండ', 'హన్మకొండ'] },
  hyderabad: { en: 'Hyderabad', te: 'హైదరాబాద్', state: 'Telangana', districts: ['Hyderabad', 'Ranga Reddy', 'Rangareddy', 'Medchal', 'Medchal-Malkajgiri'], aliases: ['hyderabad', 'హైదరాబాద్', 'హైదరాబాదు', 'హైద్రాబాద్'] },
  madanapalle: { en: 'Madanapalle', te: 'మదనపల్లె', state: 'Andhra Pradesh', districts: ['Chittoor', 'Chittor', 'Annamayya'], aliases: ['madanapalle', 'madanapalli', 'మదనపల్లె', 'మదనపల్లి'] },
  punganur: { en: 'Punganur', te: 'పుంగనూరు', state: 'Andhra Pradesh', districts: ['Chittoor', 'Chittor', 'Annamayya'], aliases: ['punganur', 'పుంగనూరు'] },
};

export const sample = {
  en: 'I have 500 kilos of tomatoes in Madanapalle. My trader offered ₹8 per kg.',
  te: 'మదనపల్లెలో నా దగ్గర 500 కిలోల టమాటాలు ఉన్నాయి. వ్యాపారి కిలోకి ₹8 ఇస్తానన్నాడు.',
};

export const snapshotURL = 'https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml';
export const officialSource = 'https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi';
export const indiaDate = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(date);
export function priceCheckTime(timestamp, language) {
  const date = new Date(timestamp ?? NaN);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'te' ? 'te-IN' : 'en-IN', {
    dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Kolkata',
  }).format(date) + ' IST';
}
export const demoDate = '2026-11-15';

const demoMarkets = {
  warangal: [['Enumamula', 'ఎనుమాముల'], ['Hanamkonda', 'హనుమకొండ'], ['Jangaon', 'జనగామ']],
  hyderabad: [['Bowenpally', 'బోయిన్‌పల్లి'], ['Gudimalkapur', 'గుడిమల్కాపూర్'], ['L. B. Nagar', 'ఎల్. బి. నగర్']],
  madanapalle: [['Madanapalle', 'మదనపల్లె'], ['Punganur', 'పుంగనూరు'], ['Palamaner', 'పలమనేరు']],
};
const demoPrices = { tomato: [2400, 2250, 2550], onion: [1950, 2050, 2300], chilli: [4750, 5150, 4900] };

export function demoData(region, crop) {
  const scope = region === 'punganur' ? 'madanapalle' : region;
  const prices = scope === 'madanapalle' && crop === 'tomato' ? [1200, 1500, 1700] : demoPrices[crop];
  if (!prices) return { kind: 'unavailable', reason: 'no-records', rows: [] };
  const markets = demoMarkets[scope].map(([market, marketTe], index) => ({
    id: market, market, marketTe, district: '', state: regions[region].state,
    date: demoDate, variety: 'Local', grade: 'FAQ', paisePerQuintal: prices[index] * 100,
    commodity: crops[crop].api, source: 'demo', priceUnit: 'INR/quintal', fetchedAt: null, min: null, max: null,
    transport: '', selling: '',
  }));
  return { kind: 'demo', reason: 'demo', rows: markets };
}

export function cleanTranscript(raw) {
  return String(raw).normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').trim();
}

export function transcriptIssue(text) {
  if (/(?!(?:\p{Script=Latin}|\p{Script=Telugu}))\p{L}/u.test(text)) return 'unsupportedTranscript';
  return '';
}

export function normalizeDigits(value) {
  return String(value).replace(/[౦-౯०-९]/gu, digit => String(digit.charCodeAt(0) % 16 - 6))
    .replace(/(?<![\d,])(?:\d{1,3}(?:[,\u202f]\d{3})+|\d{1,2}(?:[,\u202f]\d{2})*[,\u202f]\d{3})(?![\d,])/gu, number => number.replace(/[,\u202f]/gu, '')).trim();
}

const qtyUnits = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  quintal: 'q', quintals: 'q', qtl: 'q', q: 'q', tonne: 't', tonnes: 't',
  'metric ton': 't', 'metric tons': 't', 'metric tonne': 't', 'metric tonnes': 't', 'కిలో': 'kg', 'కిలోలు': 'kg', 'కిలోల': 'kg', 'కిలోగ్రాములు': 'kg', 'kilo lu': 'kg', 'kilolu': 'kg', 'కేజీ': 'kg', 'కేజీలు': 'kg', 'కేజీల': 'kg', 'కెజి': 'kg', 'కెజీలు': 'kg',
  'క్వింటాల్': 'q', 'క్వింటాళ్లు': 'q', 'క్వింటాళ్ల': 'q', 'క్వింటాలు': 'q', 'క్వింటాళ్ళు': 'q', 'క్వింటాళ్ళ': 'q',
  'టన్ను': 't', 'టన్నులు': 't', 'టన్నుల': 't',
};
const decimal = '(\\d+(?:\\.\\d+)?|\\.\\d+)';
const unitPattern = Object.keys(qtyUnits).sort((a, b) => b.length - a.length).join('|');
const edge = '(?![\\p{L}\\p{M}\\d])';
const leftEdge = '(?<![\\p{L}\\p{M}\\d.,+−–-])';

const ones = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((name, n) => [name, n]));
const tens = Object.fromEntries('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((name, n) => [name, 20 + n * 10]));
const telugu = {
  సున్నా: 0, ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8,
  తొమ్మిది: 9, పది: 10, పదకొండు: 11, పన్నెండు: 12, పదమూడు: 13, పద్నాలుగు: 14, పదిహేను: 15, పదహారు: 16, పదిహేడు: 17, పద్దెనిమిది: 18, పందొమ్మిది: 19,
  ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
};
const scales = { hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000, million: 1000000,
  వంద: 100, వందల: 100, వందలు: 100, వెయ్యి: 1000, వేయి: 1000, వేల: 1000, వేలు: 1000, లక్ష: 100000, లక్షల: 100000 };
const numbers = { ...ones, ...tens, ...telugu };
const numberToken = Object.keys({ ...numbers, ...scales }).sort((a, b) => b.length - a.length).join('|');
const wordNumber = new RegExp('(?<![\\p{L}\\p{M}\\d])(?:' + numberToken + ')(?:(?:[ -]+|\\s+and\\s+)(?:' + numberToken + '))*(?![\\p{L}\\p{M}\\d])', 'gu');

function spokenNumber(phrase) {
  let total = 0;
  let part = null;
  let scaleLimit = Infinity;
  for (const word of phrase.split(/[ -]+/u).filter(word => word !== 'and')) {
    if (Object.hasOwn(scales, word)) {
      const scale = scales[word];
      if (scale >= scaleLimit && scale !== 100) return phrase;
      part = (part ?? 1) * scale;
      if (scale > 100) {
        total += part;
        part = null;
        scaleLimit = scale;
      }
    } else {
      const value = numbers[word];
      if (part !== null && (part % 100 !== 0 && !(part % 100 >= 20 && part % 10 === 0 && value > 0 && value < 10))) return phrase;
      part = (part ?? 0) + value;
    }
  }
  return String(total + (part ?? 0));
}

export function normalizeSpeech(raw) {
  return normalizeDigits(cleanTranscript(raw)).toLowerCase().replace(wordNumber, spokenNumber)
    .replace(/\bhalf\s+(?:a\s+)?(?=tonnes?\b|quintals?\b)/gu, '0.5 ')
    .replace(/\ba\s+(?=tonne\b|quintal\b)/gu, '1 ')
    .replace(/అర\s*(?=టన్ను|క్వింటాల్)/gu, '0.5 ');
}

function mentions(options, text) {
  const found = new Set();
  for (const [key, option] of Object.entries(options)) {
    for (const alias of option.aliases) {
      const pattern = new RegExp('(?<![\\p{L}\\p{M}])' + alias + (/^[a-z]/.test(alias) ? edge : ''), 'gu');
      for (const m of text.matchAll(pattern)) {
        const prefix = text.slice(0, m.index);
        const suffix = text.slice(m.index + m[0].length);
        if (/\bnot\s+(?:near\s+)?$/u.test(prefix) || /^\s*(?:కాదు|వద్దు)/u.test(suffix)) continue;
        found.add(key);
      }
    }
  }
  return [...found];
}

const cropText = text => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const cropAliases = new Map();
let longestCropName = 0;
for (const [id, crop] of Object.entries(crops)) {
  for (const original of crop.aliases) {
    const alias = cropText(original);
    if (!alias) continue;
    const forms = [alias];
    if (/[\u0c00-\u0c7f]/u.test(alias)) {
      for (const ending of ['లు', 'ల', 'లో', 'కి', 'కు', 'తో', 'ను', 'ని']) forms.push(alias + ending);
    } else if (/^[a-z]+$/u.test(alias) && !alias.endsWith('s')) {
      forms.push(alias + (/([osxz]|[cs]h)$/u.test(alias) ? 'es' : 's'));
    }
    longestCropName = Math.max(longestCropName, alias.split(' ').length);
    for (const form of forms) {
      if (!cropAliases.has(form)) cropAliases.set(form, new Set());
      cropAliases.get(form).add(id);
    }
  }
}

function cropMentions(input) {
  const words = cropText(input).split(' ');
  const matches = [];
  for (let start = 0; start < words.length; start++) {
    let phrase = words[start];
    for (let end = start; end < Math.min(start + longestCropName, words.length); end++) {
      if (end > start) phrase += ' ' + words[end];
      const ids = cropAliases.get(phrase);
      if (ids) matches.push({ ids, start, end });
    }
  }
  const longest = matches.filter(match => !matches.some(other =>
    other.start <= match.start && other.end >= match.end &&
    (other.start < match.start || other.end > match.end)));
  const active = longest.filter(({ start, end }) => words[start - 1] !== 'not' &&
    !/^(?:కాదు|వద్దు)/u.test(words[end + 1] || ''));
  const ids = [...new Set(active.flatMap(match => [...match.ids]))];
  const cropNeedsType = (ids.length === 2 && ids.includes('paddy') && ids.includes('crop-3')) ||
    (ids.length === 1 && ids[0] === 'crop-3' &&
      active.every(({ start, end }) => start === end && words[start] === 'rice'));
  return { ids, cropNeedsType };
}

export function interpretTranscript(raw) {
  const text = normalizeSpeech(raw);
  const spokenPriceUnit = '(కిలో|కేజీ|కెజి|క్వింటాల్|టన్ను|quintal|tonne|kg|qtl)';
  const offerPatterns = [
    new RegExp('(?:₹\\s*|(?:rs\\.?|inr)\\s+)' + decimal + '\\s*(?:/|per\\s+|a\\s+)(?:\\s*)(' + unitPattern + ')' + edge, 'gu'),
    new RegExp(leftEdge + decimal + '\\s+(?:rupees?|రూపాయలు|రూపాయల|రూ\\.?)[\\s]*(?:/|per\\s+|a\\s+)(?:\\s*)(' + unitPattern + ')' + edge, 'gu'),
    new RegExp('(?<![\\p{L}\\p{M}])' + spokenPriceUnit + '\\s*(?:కి|కు)\\s*(?:₹|రూ\\.?)?\\s*' + decimal + edge, 'gu'),
    new RegExp('(?:₹\\s*|రూ\\.?\\s*)' + decimal + '\\s*' + spokenPriceUnit + '\\s*(?:కి|కు)' + edge, 'gu'),
    new RegExp('(?:offered|offering|offers|quoted|paying|offer)\\s*(?:me\\s*)?' + decimal + '\\s*(?:/|per\\s+|a\\s+)(?:\\s*)(' + unitPattern + ')' + edge, 'gu'),
    new RegExp(leftEdge + decimal + '\\s*(?:రూపాయలు|రూపాయల|రూ\\.?)\\s*' + spokenPriceUnit + '\\s*(?:కి|కు)' + edge, 'gu'),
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
        /(?:[–−-]\s*|\d+\s+to\s+|\b(?:negative|minus)\s+)$/u.test(prefix)) continue;
    quantities.set(match[1] + '/' + qtyUnits[match[2]], [match[1], qtyUnits[match[2]]]);
  }
  const { ids: cropMatches, cropNeedsType } = cropMentions(text);
  const areas = mentions(regions, text);
  const [quantity = '', quantityUnit = 'kg'] = quantities.size === 1 ? quantities.values().next().value : [];
  const [offer = '', offerUnit = 'kg'] = offers.size === 1 ? offers.values().next().value : [];
  const issues = {};
  if (cropMatches.length > 1) issues.crop = 'ambiguous';
  if (areas.length > 1) issues.region = 'ambiguous';
  if (quantities.size > 1) issues.quantity = 'ambiguous';
  if (offers.size > 1) issues.offer = 'ambiguous';
  if (!quantity && /\b(?:bags?|baskets?|crates?)\b|బస్తా|బుట్ట/u.test(text)) issues.quantity = 'unsupportedWeight';
  return { issues, cropNeedsType, lot: { crop: cropMatches.length === 1 ? cropMatches[0] : '', region: areas.length === 1 ? areas[0] : '',
    quantity, quantityUnit, offer, offerUnit, localCosts: '' } };
}

export function parseTranscript(raw) { return interpretTranscript(raw).lot; }

const expenseFields = [
  ['localCosts', /\blocal (?:trader )?(?:selling )?(?:costs?|fees?|expenses?)\b|స్థానిక ఖర్చు/u],
  ['transport', /\b(?:transport(?:ation)?|travel|truck(?:ing)?)\b|రవాణా|ప్రయాణ ఖర్చు/u],
  ['selling', /\b(?:loading|unloading|other (?:selling )?(?:expenses|costs)|selling (?:costs?|expenses)|market fees?)\b|అమ్మకం ఖర్చు|ఇతర ఖర్చు|లోడింగ్/u],
];

export function interpretUpdate(raw, rows, lot) {
  const text = normalizeSpeech(raw);
  const summary = interpretTranscript(raw);
  const issues = new Set(Object.keys(summary.issues));
  const values = {};
  for (const field of ['crop', 'region', 'quantity', 'offer']) {
    if (summary.lot[field]) {
      values[field] = summary.lot[field];
      if (field === 'quantity' || field === 'offer') values[field + 'Unit'] = summary.lot[field + 'Unit'];
    }
  }
  const names = Object.fromEntries(rows.map(row => [row.id, { aliases: [row.market, row.marketTe].filter(Boolean)
    .map(name => name.toLowerCase())
    .map(name => name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')) }]));
  const destinations = mentions(names, text);
  const selectMarket = /\b(?:compare|switch|change mandi|choose mandi)\b|మార్చండి|పోల్చండి/u.test(text);
  const explicitTarget = /\b(?:transport|travel)\s+to\s+[\p{L}]|మండీకి/u.test(text);
  const market = destinations.length === 1 ? destinations[0] : '';
  if ((selectMarket || explicitTarget) && !market) issues.add('market');
  if (market && values.region && !/\b(?:i am|i live|i'm|near|from)\b|దగ్గర|లో నా/u.test(text)) delete values.region;
  const edits = {};
  const clauses = text.split(/[;,\n]|\.(?!\d)|(?<=\d|rupees?)\s+and\s+(?=(?:other|(?:the |my )?local trader|transport|selling|loading|my trader)\b)|\s+మరియు\s+/u);
  for (const clause of clauses) {
    const localExpense = expenseFields[0][1].test(clause);
    const matches = expenseFields.filter(([field, marker]) => marker.test(clause) && !(localExpense && field === 'selling'));
    const money = [...clause.matchAll(/(?<![\d.])[-+−]?\s*(\d+(?:\.\d+)?)(?![\d.])/gu)];
    if (matches.length > 1) {
      matches.forEach(([key]) => issues.add(key));
      continue;
    }
    if (matches.length) {
      const [field] = matches[0];
      if (money.length === 1 && fixed(money[0][0], 2, 100000000) !== null && !/\b(?:minus|negative|per)\b|\//u.test(clause)) {
        const value = money[0][1];
        if (edits[field] !== undefined && edits[field] !== value) issues.add(field);
        edits[field] = value;
      } else issues.add(field);
    } else if (!values.offer && /\b(?:trader|buyer)\b.*\b(?:offering|offers|offered|offer)\b|వ్యాపారి.*ఇస్త/u.test(clause)) {
      if (money.length === 1 && fixed(money[0][0], 2, 1000000) > 0 && lot.offer &&
          !/\b(?:per|for|bags?|quintals?|kilos?|tonnes?|kg|minus|negative)\b|\/|కిలో|క్వింటాల్|టన్ను/u.test(clause)) {
        values.offer = money[0][1];
        values.offerUnit = lot.offerUnit;
      } else issues.add('offer');
    }
  }
  if (Object.hasOwn(edits, 'localCosts')) {
    values.localCosts = edits.localCosts;
    delete edits.localCosts;
  }
  if (values.quantity && lotGrams({ ...lot, ...values }) === null) issues.add('quantity');
  if (values.offer && validateLot({ ...lot, ...values }).offer) issues.add('offer');
  return { values, costs: edits, market, selectMarket, issues: [...issues] };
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

export function lotGrams(lot) {
  const quantity = fixed(lot.quantity, 3, 100000);
  if (!Object.hasOwn(unitGrams, lot.quantityUnit) || quantity === null) return null;
  const grams = unitGrams[lot.quantityUnit] * quantity / 1000;
  return Number.isSafeInteger(grams) && grams >= 1 && grams <= 1000000000 ? grams : null;
}

export function validateLot(lot) {
  const offer = fixed(lot.offer, 2, 1000000);
  const localCosts = fixed(lot.localCosts, 2, 100000000);
  return {
    crop: !Object.hasOwn(crops, lot.crop), region: !Object.hasOwn(regions, lot.region),
    quantity: lotGrams(lot) === null,
    offer: !Object.hasOwn(unitGrams, lot.offerUnit) || offer === null || offer === 0,
    localCosts: localCosts === null,
  };
}

function grossPaise(price, grams, priceUnitGrams) {
  const denominator = BigInt(priceUnitGrams);
  return Number((BigInt(price) * BigInt(grams) + denominator / 2n) / denominator);
}

export function calculateLocal(lot) {
  const grams = lotGrams(lot);
  const invalid = validateLot(lot);
  if (grams === null || invalid.offer) return { grams, gross: null, cost: null, net: null };
  const gross = grossPaise(fixed(lot.offer, 2, 1000000), grams, unitGrams[lot.offerUnit]);
  const cost = fixed(lot.localCosts, 2, 100000000);
  return { grams, gross, cost, net: cost === null ? null : gross - cost };
}

export function estimateMarket(row, grams, transport, selling, localNet) {
  const travelCost = fixed(transport, 2, 100000000);
  const sellingCost = fixed(selling, 2, 100000000);
  const gross = grams === null ? null : grossPaise(row.paisePerQuintal, grams, unitGrams.q);
  const complete = gross !== null && travelCost !== null && sellingCost !== null;
  const net = complete ? gross - travelCost - sellingCost : null;
  return { gross, travelCost, sellingCost, net, difference: complete && localNet != null ? net - localNet : null };
}

export function discoveryGroups(rows) {
  const newest = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.state, row.district, row.market, row.variety, row.grade].map(value => String(value ?? '').toLowerCase()));
    if (!newest.has(key) || row.date > newest.get(key).date) newest.set(key, row);
  }
  const groups = new Map();
  for (const row of newest.values()) {
    const key = JSON.stringify([row.variety?.toLowerCase(), row.grade?.toLowerCase(), row.date]);
    if (!groups.has(key)) groups.set(key, { key, variety: row.variety, grade: row.grade, date: row.date, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date) || b.rows.length - a.rows.length);
}

export function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!row.variety || !row.grade) continue;
    const key = JSON.stringify([row.variety.toLowerCase(), row.grade.toLowerCase()]);
    if (!groups.has(key) || row.date > groups.get(key).date) {
      groups.set(key, { key, date: row.date, variety: row.variety, grade: row.grade, rows: [] });
    }
    const group = groups.get(key);
    if (row.date === group.date) group.rows.push(row);
  }
  return [...groups.values()].sort((a, b) => b.rows.length - a.rows.length || b.date.localeCompare(a.date));
}
