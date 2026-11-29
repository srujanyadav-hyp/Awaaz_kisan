import { calculateLocal, discoveryGroups, estimateMarket, fixed, interpretTranscript, interpretUpdate,
  cleanTranscript, lotGrams, normalizeSpeech, parseTranscript, sample, transcriptIssue, validateLot } from './domain.mjs';
import { administrativePlaceName } from './nearby.mjs';

const marketReadBatchSize = 3;

export function marketReadBatches(rows) {
  const batches = [];
  for (const row of rows) {
    let batch = batches.at(-1);
    if (!batch || batch.length === marketReadBatchSize || batch[0].date !== row.date) {
      batch = [];
      batches.push(batch);
    }
    batch.push(row);
  }
  return batches;
}

const expenseKeys = ['localCosts', 'transport', 'selling'];
const yes = /^(?:(?:yes|yeah|yep|correct|confirm|okay|ok)(?:[,\s]+(?:please|correct|go ahead|it does|that(?:['’]s| is) (?:right|correct)))?|that(?:['’]s| is) (?:right|correct)|it does|అవును(?:[,\s]+(?:సరే|నిజమే|సరిపోతుంది))?|అవునండి|సరే|సరేనండి|నిజమే|సరిపోతుంది|అవును,? ఇది సరిపోతుంది|avunu|sare)$/u;
const no = /^(?:no(?:[,\s]+(?:thanks|it doesn['’]t|that(?:['’]s| is) wrong))?|incorrect|కాదు|కాదండి|లేదు|లేదండి|సరిపోదు|kaadu)$/u;
const skip = /^(?:skip(?: it)?|no offer|no|తెలియదు|వద్దు|దాటవేయండి|లేదు)$/u;
const zero = /^(?:none|no (?:costs?|fees?|expenses?)|no|nil|లేదు|ఖర్చు లేదు|ఏమీ లేదు)$/u;
const unknownExpense = /^(?:i (?:don['’]t|do not) know|not sure|unknown|తెలియదు|నాకు తెలియదు)$/u;
const clean = text => normalizeSpeech(text).replace(/^[\s.,!?]+|[\s.,!?]+$/gu, '');
const answerPrefix = /^(?:(?:it|that) (?:is|costs?)|(?:it|that)['’]s|(?:about|around)|(?:the )?(?:total|cost|price) is)\s+/u;
const plain = text => clean(text).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const withHusk = /^(?:(?:it has |still has |it still has )?(?:the )?husk(?: on)?|with (?:the )?husk|పొట్టు ఉంది|పొట్టుతో)$/u;
const withoutHusk = /^(?:without (?:the )?husk|(?:the )?husk (?:is |was )?(?:removed|off)|పొట్టు లేదు|పొట్టు తీసినవి)$/u;
const ordinal = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, మొదటిది: 1, రెండవది: 2, మూడవది: 3 };
const editCommand = /^(?:change|correct|edit) (?:my |the )?(crop|place|location|weight|quantity|offer|local costs|transport|selling costs)$|^(పంట|ప్రాంతం|బరువు|ధర|స్థానిక ఖర్చు|రవాణా ఖర్చు|అమ్మకం ఖర్చు) మార్చండి$/u;
const fields = {
  crop: 'crop', place: 'region', location: 'region', weight: 'quantity', quantity: 'quantity', offer: 'offer',
  'local costs': 'localCosts', transport: 'transport', 'selling costs': 'selling',
  పంట: 'crop', ప్రాంతం: 'region', బరువు: 'quantity', ధర: 'offer', 'స్థానిక ఖర్చు': 'localCosts',
  'రవాణా ఖర్చు': 'transport', 'అమ్మకం ఖర్చు': 'selling',
};
const empty = () => parseTranscript('');

export async function fetchPriceData(crop, region, source, signal) {
  const query = new URLSearchParams({ crop, region, source });
  const response = await fetch('/api/prices?' + query, { signal });
  if (!response.ok) throw new Error('Price API unavailable');
  const data = await response.json();
  const allowed = { demo: ['demo'], government: ['official', 'cached'], archive: ['snapshot'] }[source];
  if (![...allowed, 'unavailable'].includes(data.kind) || !Array.isArray(data.rows)) throw new Error('Invalid price response');
  return data;
}

function moneyAnswer(text) {
  if (zero.test(text)) return '0';
  const match = /^(?:(?:₹|rs\.?|inr|రూ\.?)\s*)?(\d+(?:\.\d+)?|\.\d+)(?:\s*(?:rupees?|bucks|రూపాయలు|రూపాయల|రూ\.?))?$/u.exec(text.replace(answerPrefix, '').replace(/\s+(?:అవుతుంది|అవుతాయి|అయ్యింది)$/u, ''));
  return match && fixed(match[1], 2, 100000000) !== null ? match[1] : null;
}

function offerAnswer(text, parsed) {
  if (parsed.issues.offer || /(?:^|\s)(?:[-−]|negative\b|minus\b|మైనస్)/u.test(text)) return null;
  if (parsed.lot.offer) return [parsed.lot.offer, parsed.lot.offerUnit];
  const offer = parseTranscript('offered ' + text.replace(answerPrefix, ''));
  if (offer.offer) return [offer.offer, offer.offerUnit];
  return null;
}

function optionNumber(text) {
  const number = /^(?:(?:option|number|ఎంపిక)\s+)?(\d+)$/u.exec(text);
  return number ? Number(number[1]) : ordinal[text];
}

function findMarket(raw, options) {
  const text = plain(raw);
  const index = optionNumber(text);
  if (Number.isInteger(index)) return options[index - 1] ? [options[index - 1]] : [];
  return options.filter(row => [row.market, row.marketTe, row.marketAlias].some(name => {
    if (!name) return false;
    const alias = plain(name).replace(/\s+apmc$/u, '');
    if (text === alias || (' ' + text + ' ').includes(' ' + alias + ' ')) return true;
    return /[\u0c00-\u0c7f]/u.test(alias) && text.split(' ').some(word => word.startsWith(alias));
  }));
}

export function createConversation(load = fetchPriceData, {
  live = false, resolvePlace = () => null, findMarkets = () => null, priceSource = live ? 'government' : 'demo',
} = {}) {
  let state;
  let pendingRequest;
  function restore(checkpoint) {
    pendingRequest?.abort();
    pendingRequest = null;
    state = checkpoint ? { ...checkpoint, lot: { ...checkpoint.lot }, costMemory: new Map(checkpoint.costMemory) } :
      { stage: live ? 'region' : 'crop', lot: empty(), source: priceSource,
      origin: null, nearbyMarkets: null, radius: 100, data: null, options: [], candidates: [], placeCandidates: [],
      row: null, proposal: null, editing: '', offerSkipped: false, costMemory: new Map(), localCost: null,
      riceQuestion: null, readPage: 0, issue: '', lastAnswer: '' };
  }
  function reset() { restore(); }
  reset();

  function setOrigin(origin) {
    if (state.stage !== 'region' || !origin) return;
    state.origin = origin;
    state.nearbyMarkets = findMarkets(origin);
    state.placeCandidates = [];
    state.stage = state.lot.crop ? 'scope' : 'crop';
  }

  function offerPlaces(places) {
    state.placeCandidates = places;
    state.issue = places.some(place => place.suggested) ? 'suggestedPlace' : 'ambiguousPlace';
    return '';
  }

  function setRadius(radius) {
    if (!live || ![50, 100].includes(radius)) return;
    state.radius = radius;
    state.readPage = 0;
    state.row = null;
    state.candidates = [];
    const rows = (state.data?.rows || []).filter(row => row.distanceKm <= radius);
    state.options = discoveryGroups(rows).flatMap(group => group.rows.sort((a, b) =>
      b.paisePerQuintal - a.paisePerQuintal || a.distanceKm - b.distanceKm));
    state.stage = state.options.length ? 'markets' : 'unavailable';
  }

  function advance() {
    const { lot, row, offerSkipped, localCost, costMemory } = state;
    const grams = lotGrams(lot);
    const saved = costMemory.get(row?.id);
    const expenses = saved?.grams === grams ? saved : {};
    const invalid = validateLot(lot);
    state.stage = !grams ? 'quantity' : invalid.offer && !offerSkipped ? 'offer' :
      !invalid.offer && localCost?.grams !== grams ? 'localCosts' :
      expenses.transport == null ? 'transport' : expenses.selling == null ? 'selling' : 'result';
  }

  async function prices(source = priceSource) {
    pendingRequest?.abort();
    const request = new AbortController();
    pendingRequest = request;
    const { crop, region } = state.lot;
    state.source = source;
    state.stage = 'loading';
    state.row = null;
    state.options = [];
    state.candidates = [];
    state.readPage = 0;
    let data;
    try { data = await load(crop, live ? state.origin : region, source, request.signal, state.nearbyMarkets); }
    catch { data = { kind: 'unavailable', reason: 'feed-unavailable', rows: [] }; }
    if (request.signal.aborted) return;
    pendingRequest = null;
    state.data = data;
    if (live) return setRadius(state.radius);
    state.options = discoveryGroups(data.rows).flatMap(group => group.rows);
    state.stage = state.options.length ? 'markets' : 'unavailable';
  }

  function startTour() {
    reset();
    state.lot = parseTranscript(sample.en);
    return prices('demo');
  }

  function apply(changes) {
    const { lot, row, costMemory } = state;
    const scopeChanged = (changes.crop && changes.crop !== lot.crop) ||
      (changes.region && changes.region !== lot.region);
    const { localCosts, transport, selling, ...values } = changes;
    state.lot = { ...lot, ...values };
    const grams = lotGrams(state.lot);
    if (localCosts != null) state.localCost = { value: localCosts, grams };
    if (row && (transport != null || selling != null)) {
      const previous = costMemory.get(row.id);
      costMemory.set(row.id, { ...(previous?.grams === grams ? previous : {}), grams,
        ...(transport == null ? {} : { transport }), ...(selling == null ? {} : { selling }) });
    }
    if (values.offer) state.offerSkipped = false;
    if (scopeChanged) {
      state.row = null;
      state.data = null;
      state.options = [];
      costMemory.clear();
      state.stage = 'scope';
    }
    return scopeChanged;
  }

  function propose(changes) {
    state.proposal = { changes, previousStage: state.stage };
    state.stage = 'confirmChange';
  }

  function keepSpokenSaleDetails({ lot, issues }) {
    const invalid = validateLot(lot);
    for (const field of ['quantity', 'offer']) {
      if (invalid[field] || issues[field]) continue;
      state.lot[field] = lot[field];
      state.lot[field + 'Unit'] = lot[field + 'Unit'];
    }
  }

  function askRiceType(parsed) {
    state.riceQuestion = { parsed, initialCrop: state.stage === 'crop' && !state.editing };
    state.stage = 'riceType';
  }

  function summary() {
    const { lot, row, localCost, costMemory } = state;
    const grams = lotGrams(lot);
    const local = calculateLocal({ ...lot, localCosts: localCost?.grams === grams ? localCost.value : '' });
    const expenses = costMemory.get(row?.id);
    const valid = expenses?.grams === grams;
    return {
      local,
      total: row ? estimateMarket(row, grams, valid ? expenses.transport : '', valid ? expenses.selling : '', local.net) : null,
    };
  }

  async function answer(input) {
    const raw = cleanTranscript(input);
    const text = clean(raw);
    if (!text || state.stage === 'loading') return '';
    if (/^(?:stop(?: listening)?|pause|ఆపు|ఆపండి)$/u.test(text)) return 'stop';
    if (/^(?:english|switch to english|ఇంగ్లీష్|ఆంగ్లం)$/u.test(text)) return 'en';
    if (/^(?:telugu|switch to telugu|తెలుగు)$/u.test(text)) return 'te';
    if (/^(?:repeat(?: that)?|say it again|మళ్లీ చెప్పండి|మళ్ళీ చెప్పండి)$/u.test(text)) return 'repeat';
    const scriptIssue = transcriptIssue(raw);
    state.lastAnswer = scriptIssue ? '' : raw;
    state.issue = live && state.stage === 'region' ? '' : scriptIssue;
    if (state.issue) return '';
    if (/^(?:start over|new sale|కొత్త అమ్మకం|మళ్లీ మొదలు)$/u.test(text)) return live ? reset() : startTour();
    if (!live && /^(?:try (?:the )?(?:fictional )?example|(?:fictional )?example|ఊహాత్మక ఉదాహరణ|ఉదాహరణ)$/u.test(text)) return startTour();
    if (live && /^(?:change (?:my )?(?:place|location|town)|ప్రాంతం మార్చండి)$/u.test(text)) {
      state.origin = null;
      state.nearbyMarkets = null;
      state.placeCandidates = [];
      state.data = null;
      state.options = [];
      state.row = null;
      state.costMemory.clear();
      state.editing = '';
      state.riceQuestion = null;
      state.stage = 'region';
      return '';
    }
    if (live && state.data && ['markets', 'unavailable', 'result'].includes(state.stage)) {
      const radius = /^(?:show |within (?:a )?|search )?(50|100)\s*(?:km|kilometers?|kilometres?|కిలోమీటర్లు?|కిలోమీటర్లలో|కి\.?\s*మీ\.?)?(?: radius)?$/u.exec(text);
      if (radius) return setRadius(Number(radius[1]));
    }
    const { stage, lot, row, options } = state;
    const parsed = interpretTranscript(raw);
    const edit = editCommand.exec(text);
    const editField = edit ? fields[edit[1] || edit[2]] : '';
    const cropIssue = parsed.issues.crop ? 'multipleCrops' : 'unrecognizedCrop';
    if (live && stage === 'riceType') {
      const crop = withHusk.test(text) ? 'paddy' : withoutHusk.test(text) ? 'crop-3' :
        !parsed.cropNeedsType && parsed.lot.crop;
      if (!crop) { state.issue = 'riceType'; return ''; }
      const { parsed: first, initialCrop } = state.riceQuestion;
      state.riceQuestion = null;
      state.editing = '';
      if (initialCrop) {
        if (!first.issues.crop) keepSpokenSaleDetails(first);
        keepSpokenSaleDetails(parsed);
      }
      apply({ crop });
      state.stage = 'scope';
      return '';
    }
    if (live && stage === 'region') {
      const current = state;
      const candidates = state.placeCandidates;
      if (candidates.length) {
        const index = optionNumber(plain(raw));
        if (Number.isInteger(index)) {
          return candidates[index - 1] ? setOrigin(candidates[index - 1]) : offerPlaces(candidates);
        }
        if (yes.test(text)) return candidates.length === 1 ? setOrigin(candidates[0]) : offerPlaces(candidates);
        if (no.test(text)) {
          state.placeCandidates = [];
          state.issue = 'region';
          return '';
        }
        const qualifier = administrativePlaceName(text);
        const clarified = candidates.filter(place =>
          [place.district, place.state].some(name => administrativePlaceName(name) === qualifier));
        if (clarified.length === 1 && !clarified[0].suggested) return setOrigin(clarified[0]);
        if (clarified.length) return offerPlaces(clarified);
      }
      let found;
      try { found = await resolvePlace(raw); }
      catch {
        if (state === current) state.issue = 'placeUnavailable';
        return '';
      }
      if (state !== current) return '';
      if (Array.isArray(found)) {
        if (found.length === 1 && !found[0].suggested) return setOrigin(found[0]);
        if (found.length) return offerPlaces(found);
        state.placeCandidates = [];
        state.issue = scriptIssue || 'region';
      } else if (found) setOrigin(found);
      else state.issue = scriptIssue || 'region';
      return '';
    }
    if (live && ['crop', 'scope'].includes(stage) && parsed.cropNeedsType) return askRiceType(parsed);
    if (live && stage === 'crop' && !state.editing) {
      if (!parsed.lot.crop || parsed.issues.crop) { state.issue = cropIssue; return ''; }
      apply({ crop: parsed.lot.crop });
      keepSpokenSaleDetails(parsed);
      state.stage = 'scope';
      return '';
    }
    if (!state.editing && (stage === 'crop' || stage === 'region')) {
      const next = { ...lot };
      for (const key of ['crop', 'region', 'quantity', 'offer']) {
        if (parsed.lot[key] && !parsed.issues[key]) {
          next[key] = parsed.lot[key];
          if (key === 'quantity' || key === 'offer') next[key + 'Unit'] = parsed.lot[key + 'Unit'];
        }
      }
      if (validateLot(next).offer) next.offer = '';
      if (validateLot(next).quantity) next.quantity = '';
      state.lot = next;
      state.stage = !next.crop ? 'crop' : !next.region ? 'region' : 'scope';
      if (state.stage === stage) state.issue = stage === 'crop' ? cropIssue : stage;
      return '';
    }
    if (stage === 'scope') {
      if (/^(?:change crop|పంట మార్చండి)$/u.test(text)) { state.lot.crop = ''; state.stage = 'crop'; return ''; }
      if (/^(?:change (?:place|location)|ప్రాంతం మార్చండి)$/u.test(text)) { state.lot.region = ''; state.stage = 'region'; return ''; }
      if (yes.test(text)) return prices();
      if (no.test(text)) { state.lot = empty(); state.stage = live && !state.origin ? 'region' : 'crop'; return ''; }
      if (live && ['quantity', 'offer'].includes(editField)) {
        state.editing = 'scope';
        state.stage = editField;
        return '';
      }
      if ((parsed.lot.crop && parsed.lot.crop !== lot.crop) || (!live && parsed.lot.region && parsed.lot.region !== lot.region)) {
        apply({ ...(parsed.lot.crop ? { crop: parsed.lot.crop } : {}), ...(!live && parsed.lot.region ? { region: parsed.lot.region } : {}) });
        return '';
      }
      state.issue = 'confirm';
      return '';
    }
    if (stage === 'confirmChange') {
      const { changes, previousStage } = state.proposal;
      if (yes.test(text)) {
        state.proposal = null;
        if (!apply(changes)) {
          if (row) advance();
          else state.stage = previousStage;
        }
      } else if (no.test(text)) {
        state.proposal = null;
        state.stage = previousStage;
      } else state.issue = 'confirm';
      return '';
    }
    if (stage === 'unavailable') {
      if (/^(?:change crop|పంట మార్చండి)$/u.test(text)) {
        state.editing = live ? '' : stage;
        state.stage = 'crop';
        return '';
      }
      if (/^(?:retry|try again|government prices|మళ్లీ ప్రయత్నించండి|ప్రభుత్వ ధరలు)$/u.test(text)) return prices();
      if (live && lot.crop === 'crop-3' && parsed.lot.crop === 'paddy') {
        apply({ crop: 'paddy' });
        return '';
      }
    }
    if (/^(?:all (?:mandi )?prices|other mandis|prices only|అన్ని మండీ ధరలు|ధరలు మాత్రమే)$/u.test(text) && options.length) {
      state.row = null;
      state.stage = 'markets';
      state.readPage = 0;
      return '';
    }
    if ((stage === 'markets' || stage === 'marketChoice') && /^(?:more(?: prices)?|next(?: prices)?|మరిన్ని(?: ధరలు)?|తర్వాతి ధరలు)$/u.test(text)) {
      const choices = stage === 'marketChoice' ? state.candidates : options;
      state.readPage = (state.readPage + 1) % marketReadBatches(choices).length;
      return '';
    }
    if (stage === 'marketCheck') {
      if (yes.test(text)) return advance();
      if (no.test(text)) { state.row = null; state.stage = 'markets'; return ''; }
      state.issue = 'confirm';
      return '';
    }
    if (editField) {
      if (expenseKeys.includes(editField) && (!row || !lotGrams(lot))) { state.issue = 'chooseMarket'; return ''; }
      state.editing = stage;
      state.stage = editField;
      return '';
    }
    if (['quantity', 'offer', ...expenseKeys].includes(stage) || state.editing && ['crop', 'region'].includes(stage)) {
      if (stage === 'offer' && skip.test(text)) {
        if (state.editing) {
          state.stage = state.editing;
          state.editing = '';
          return '';
        }
        state.offerSkipped = true;
        return advance();
      }
      let changes = null;
      if (stage === 'quantity' && parsed.lot.quantity && !parsed.issues.quantity && lotGrams(parsed.lot) !== null) {
        changes = { quantity: parsed.lot.quantity, quantityUnit: parsed.lot.quantityUnit };
      } else if (stage === 'offer') {
        const value = offerAnswer(text, parsed);
        if (value && !validateLot({ ...lot, offer: value[0], offerUnit: value[1] }).offer) changes = { offer: value[0], offerUnit: value[1] };
      } else if (['crop', 'region'].includes(stage) && parsed.lot[stage] && !parsed.issues[stage]) {
        changes = { [stage]: parsed.lot[stage] };
      } else if (expenseKeys.includes(stage)) {
        if (unknownExpense.test(text)) { state.issue = 'unknownExpense'; return ''; }
        const update = interpretUpdate(raw, row ? [row] : [], lot);
        const value = moneyAnswer(text) ?? (!update.issues.length ? update.values[stage] ?? update.costs[stage] : null);
        if (value != null) changes = { [stage]: value };
      }
      if (!changes) { state.issue = stage === 'crop' ? cropIssue : stage; return ''; }
      if (state.editing) {
        state.stage = state.editing;
        state.editing = '';
        propose(changes);
        return '';
      }
      apply(changes);
      return advance();
    }
    if (['markets', 'marketChoice', 'result'].includes(stage)) {
      const choices = stage === 'marketChoice' ? state.candidates : options;
      const available = findMarket(raw, choices);
      if (available.length > 1) {
        state.candidates = available;
        state.stage = 'marketChoice';
        state.readPage = 0;
        return '';
      }
      if (available.length === 1) {
        if (!available[0].variety || !available[0].grade) { state.issue = 'reference'; return ''; }
        state.row = available[0];
        state.stage = 'marketCheck';
        return '';
      }
    }
    if (live && parsed.cropNeedsType) return askRiceType(parsed);
    const update = interpretUpdate(raw, row ? [row] : [], lot);
    if (live) delete update.values.region;
    if (!update.issues.length && Object.keys({ ...update.values, ...update.costs }).length &&
        (row || !Object.keys(update.costs).length) &&
        (lotGrams(lot) || ![...expenseKeys].some(key => key in update.values || key in update.costs))) {
      propose({ ...update.values, ...update.costs });
    } else {
      state.issue = stage === 'markets' || stage === 'marketChoice' ? 'chooseMarket' : 'unknown';
    }
    return '';
  }

  function snapshot() {
    // Reports and place matches are shared. The sale and cost map can change in place.
    return { ...state, lot: { ...state.lot }, costMemory: new Map(state.costMemory) };
  }

  return { get state() { return state; }, answer, reset, snapshot, restore, summary, setOrigin, setRadius, startTour };
}
