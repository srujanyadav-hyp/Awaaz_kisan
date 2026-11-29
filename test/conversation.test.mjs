import { readFileSync } from 'node:fs';
import { makeLocationIndex } from '../public/nearby.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConversation } from '../public/conversation.mjs';
import { comparisonNarration, createNarration } from '../public/speech.mjs';
import { createGuide } from '../public/guide.mjs';
import { demoData } from '../public/domain.mjs';
import { guidedStrings, strings } from '../public/strings.mjs';
import { createPriceProvider } from '../agmarknet.mjs';

const provider = createPriceProvider({ key: '' });
const index = makeLocationIndex(JSON.parse(readFileSync(new URL('../data/market-locations.json', import.meta.url))));
const liveGuide = () => createConversation(async (crop, origin) => {
  const area = origin.state === 'Andhra Pradesh' ? 'madanapalle' : 'hyderabad';
  const archive = await provider(area, crop, 'archive');
  return archive.kind === 'snapshot' ? { kind: 'official', rows: index.nearbyRows(archive.rows, origin, 100) } :
    { kind: 'unavailable', reason: 'no-records', rows: [] };
}, { live: true, resolvePlace: index.resolvePlace });
const guide = () => createConversation((crop, area, source) => provider(area, crop, source));
async function turns(flow, answers) {
  for (const [answer, stage] of answers) {
    await flow.answer(answer);
    assert.equal(flow.state.stage, stage, answer);
  }
}

test('English guided comparison runs through spoken commands and recalculates a revised offer', async () => {
  const flow = guide();
  await turns(flow, [
    ['try example', 'markets'], ['Punganur', 'marketCheck'], ['yes', 'localCosts'],
    ['zero', 'transport'], ['one thousand rupees', 'selling'], ['two hundred', 'result'],
  ]);
  assert.equal(flow.summary().total.net, 630000);
  assert.equal(flow.summary().local.net, 400000);
  assert.equal(flow.summary().total.difference, 230000);
  await turns(flow, [
    ['change offer', 'offer'], ['thirteen', 'offer'], ['negative thirteen rupees per kilo', 'offer'],
    ['thirteen rupees per kilo', 'confirmChange'], ['yes', 'result'],
  ]);
  assert.equal(flow.summary().total.difference, -20000);
  await turns(flow, [['change weight', 'quantity'], ['seven hundred kilos', 'confirmChange'], ['yes', 'localCosts']]);
  assert.equal(flow.summary().total.net, null);
  assert.equal(await flow.answer('stop'), 'stop');
});

test('existing weight and offer commands correct the captured details before price lookup', async () => {
  const flow = liveGuide();
  await turns(flow, [
    ['Madanapalle', 'crop'],
    ['I have 500 kilos of tomatoes. My trader offered 8 rupees per kilo.', 'scope'],
    ['change weight', 'quantity'], ['six hundred kilos', 'confirmChange'], ['no', 'scope'],
  ]);
  assert.equal(flow.state.lot.quantity, '500');
  await turns(flow, [
    ['బరువు మార్చండి', 'quantity'], ['six hundred kilos', 'confirmChange'], ['yes', 'scope'],
    ['change offer', 'offer'], ['9 rupees per kilo', 'confirmChange'], ['yes', 'scope'],
  ]);
  assert.equal(flow.state.lot.crop, 'tomato');
  assert.equal(flow.state.origin.label, 'Madanapalle');
  assert.equal(flow.state.lot.quantity, '600');
  assert.equal(flow.state.lot.offer, '9');
  assert.equal(flow.state.data, null);
  await turns(flow, [['yes', 'markets'], ['Punganur', 'marketCheck'], ['yes', 'localCosts']]);
});

test('an unknown transport expense requires a real total and leaves prices available', async () => {
  const flow = guide();
  await turns(flow, [
    ['example', 'markets'], ['Punganur', 'marketCheck'], ['yes', 'localCosts'],
    ['zero', 'transport'], ["I don't know", 'transport'],
  ]);
  assert.equal(flow.state.issue, 'unknownExpense');
  assert.equal(flow.summary().total.net, null);
  await turns(flow, [['transport is 12 rupees per km', 'transport']]);
  assert.equal(flow.summary().total.travelCost, null);
  await turns(flow, [['all mandi prices', 'markets'], ['Punganur', 'marketCheck'], ['yes', 'transport'],
    ['zero', 'selling'], ['zero', 'result']]);
  assert.equal(flow.summary().total.net, 750000);
});

test('Telugu live questions start with location and calculate from dated government rows', async () => {
  const flow = liveGuide();
  await turns(flow, [
    ['మదనపల్లె దగ్గర', 'crop'], ['నాకు టమాటా ఉన్నాయి', 'scope'], ['అవును', 'markets'], ['పుంగనూరు', 'marketCheck'], ['అవును', 'quantity'],
    ['ఐదు క్వింటాళ్లు', 'offer'], ['కిలోకు ఎనిమిది రూపాయలు', 'localCosts'], ['సున్నా', 'transport'],
    ['వెయ్యి రూపాయలు', 'selling'], ['రెండు వందల రూపాయలు', 'result'],
  ]);
  assert.equal(flow.state.data.kind, 'official');
  assert.equal(flow.state.row.date, '2023-10-18');
  assert.equal(flow.summary().total.net, 380000);
  assert.equal(flow.summary().total.difference, -20000);
  assert.equal(await flow.answer('ఇంగ్లీష్'), 'en');
});

test('ambiguous rice prompts for the husk and preserves existing sale details through clarification', async () => {
  const requests = [];
  const flow = createConversation(async (crop, origin, source) => {
    requests.push({ crop, place: origin.label, source });
    return { kind: 'unavailable', reason: 'no-records', rows: [] };
  }, { live: true, resolvePlace: index.resolvePlace });
  await turns(flow, [
    ['Madanapalle', 'crop'], ['I have 500 kilos of rice and my trader offered 23 rupees per kg', 'riceType'],
    ['rice', 'riceType'], ['పొట్టు ఉంది', 'scope'],
  ]);
  assert.deepEqual(requests, []);
  assert.equal(flow.state.lot.crop, 'paddy');
  assert.equal(flow.state.lot.quantity, '500');
  assert.equal(flow.state.lot.offer, '23');
  await turns(flow, [
    ['yes', 'unavailable'], ['change crop', 'crop'], ['Raw rice', 'riceType'], ['without the husk', 'scope'],
    ['yes', 'unavailable'], ['వడ్లు', 'scope'], ['yes', 'unavailable'],
  ]);
  assert.deepEqual(requests, ['paddy', 'crop-3', 'paddy'].map(crop => ({ crop, place: 'Madanapalle', source: 'government' })));
  assert.equal(flow.state.lot.quantity, '500');
  assert.equal(flow.state.lot.offer, '23');
  await turns(flow, [
    ['start over', 'region'], ['Madanapalle', 'crop'], ['I have 500 kilos of rice and paddy', 'riceType'], ['paddy', 'scope'],
  ]);
  assert.equal(flow.state.lot.quantity, '');
});

test('specific rice and paddy answers skip the clarification and choose the right catalog commodity', async () => {
  const examples = [
    ['Un-milled rice', 'paddy'], ['rice with the husk off', 'crop-3'], ['rice with husk removed', 'crop-3'], ['బియ్యం', 'crop-3'],
    ['grade A paddy', 'crop-620'], ['బాస్మతి వడ్లు', 'crop-343'], ['బాస్మతి బియ్యం', 'crop-569'],
    ['broken rice', 'crop-244'], ['not milled rice, I have paddy', 'paddy'],
  ];
  for (const [phrase, crop] of examples) {
    const flow = liveGuide();
    await turns(flow, [['Madanapalle', 'crop'], [phrase, 'scope']]);
    assert.equal(flow.state.lot.crop, crop, phrase);
  }
});

test('expanded crop vocabulary still requires a real matching report and supports skipping an offer', async () => {
  const flow = liveGuide();
  await turns(flow, [
    ['Hyderabad', 'crop'], ['I have five quintals of potato', 'scope'], ['yes', 'markets'], ['option one', 'marketCheck'], ['yes', 'offer'],
    ['skip', 'transport'], ['none', 'selling'], ['no fees', 'result'],
  ]);
  assert.equal(flow.state.lot.crop, 'potato');
  assert.equal(flow.state.data.kind, 'official');
  assert.equal(flow.summary().local.net, null);
  assert.ok(flow.summary().total.net > 0);
  await turns(flow, [['all prices', 'markets'], ['change crop', 'crop'], ['chickpea', 'confirmChange'], ['yes', 'scope'], ['yes', 'unavailable']]);
  await turns(flow, [['try example', 'unavailable']]);
  assert.equal(flow.state.source, 'government');
  assert.equal(flow.state.options.length, 0);
});

test('guide asks again for an ambiguous answer and retains independent costs for each mandi', async () => {
  const flow = guide();
  await turns(flow, [
    ['tomato or onion', 'crop'], ['example', 'markets'], ['2', 'marketCheck'], ['yes', 'localCosts'],
    ['zero', 'transport'], ['1000', 'selling'], ['200', 'result'], ['Madanapalle', 'marketCheck'],
    ['yes', 'transport'], ['600', 'selling'], ['200', 'result'], ['Punganur', 'marketCheck'], ['yes', 'result'],
  ]);
  assert.equal(flow.summary().total.net, 630000);
  assert.equal(flow.summary().total.difference, 230000);
});

test('an old price response cannot replace a reset conversation', async () => {
  let resolve;
  const flow = createConversation(() => new Promise(done => { resolve = done; }));
  await flow.answer('tomatoes near Madanapalle');
  const pending = flow.answer('yes');
  assert.equal(flow.state.stage, 'loading');
  flow.reset();
  resolve(demoData('madanapalle', 'tomato'));
  await pending;
  assert.equal(flow.state.stage, 'crop');
  assert.equal(flow.state.data, null);
});

test('natural confirmations and expense replies progress without guessing amounts', async () => {
  const flow = guide();
  await turns(flow, [
    ['example', 'markets'], ['Punganur', 'marketCheck'],
    ["yes, that's right", 'localCosts'], ['The total is zero rupees', 'transport'],
    ['it costs one thousand rupees', 'selling'], ['200 or 300 rupees', 'selling'],
    ["that's two hundred rupees", 'result'],
  ]);
  assert.equal(flow.summary().total.net, 630000);
  await turns(flow, [
    ['change offer', 'offer'], ["it's thirteen per kilo", 'confirmChange'],
    ['అవును, సరే', 'result'],
  ]);
  assert.equal(flow.summary().total.difference, -20000);
  assert.equal(await flow.answer('repeat that'), 'repeat');
});

test('dictated carrots open a real lookup and crop feedback distinguishes missing matches and ambiguity', async () => {
  const requested = [];
  const flow = createConversation(async (crop, origin, source) => {
    requested.push({ crop, origin: origin.label, source });
    return { kind: 'unavailable', reason: 'no-records', rows: [] };
  }, { live: true, resolvePlace: index.resolvePlace });
  await turns(flow, [['Hyderabad', 'crop'], ['unlisted crop name', 'crop']]);
  assert.equal(flow.state.issue, 'unrecognizedCrop');
  await turns(flow, [['carrot and onion', 'crop']]);
  assert.equal(flow.state.issue, 'multipleCrops');
  await turns(flow, [['Carrots', 'scope'], ['yes', 'unavailable']]);
  assert.deepEqual(requested, [{ crop: 'carrot', origin: 'Hyderabad', source: 'government' }]);
  assert.equal(flow.state.issue, '');

  flow.reset();
  await turns(flow, [['హైదరాబాద్', 'crop'], ['యాభై కిలోల క్యారెట్లు', 'scope']]);
  assert.equal(flow.state.lot.crop, 'carrot');
  assert.equal(flow.state.lot.quantity, '50');
});

test('Tamil and other unsupported scripts preserve the current question and confirmed fields', async () => {
  let lookups = 0;
  const flow = createConversation(async (crop, origin, source) => {
    lookups++;
    assert.equal(crop, 'carrot');
    assert.equal(origin.label, 'Hyderabad');
    assert.equal(source, 'government');
    return { kind: 'unavailable', rows: [] };
  }, { live: true, resolvePlace: index.resolvePlace });
  await turns(flow, [['Hyderabad', 'crop'], ['கேரட்', 'crop']]);
  assert.equal(flow.state.issue, 'unsupportedTranscript');
  assert.equal(flow.state.lot.crop, '');
  assert.equal(flow.state.lastAnswer, '');
  await turns(flow, [['गाजर', 'crop']]);
  assert.equal(flow.state.issue, 'unsupportedTranscript');
  await turns(flow, [['పదహారు కేజీల క్యారెట్లు. వ్యాపారి కేజీకి పందొమ్మిది రూపాయలు ఇస్తారు.', 'scope']]);
  assert.equal(flow.state.lot.crop, 'carrot');
  assert.equal(flow.state.lot.quantity, '16');
  assert.equal(flow.state.lot.offer, '19');
  await turns(flow, [['yes, சரி', 'scope']]);
  assert.equal(flow.state.issue, 'unsupportedTranscript');
  assert.equal(lookups, 0);
  await turns(flow, [['అవునండి', 'unavailable']]);
  assert.equal(lookups, 1);
});

test('natural Telugu amounts finish the same comparison as English', async () => {
  const flow = guide();
  await turns(flow, [
    ['example', 'markets'], ['పుంగనూరు', 'marketCheck'], ['సరేనండి', 'localCosts'],
    ['సున్నా', 'transport'], ['వెయ్యి రూపాయలు అవుతుంది', 'selling'],
    ['రెండు వందల రూపాయలు అయ్యింది', 'result'],
  ]);
  assert.equal(flow.summary().local.net, 400000);
  assert.equal(flow.summary().total.net, 630000);
});

test('narration uses the selected language, stops cleanly and keeps a no-voice fallback', () => {
  const statuses = [];
  const spoken = [];
  let cancelled = 0;
  const host = {
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: {
      getVoices: () => [
        { lang: 'en-US', name: 'English Premium' },
        { lang: 'en-IN', name: 'English Standard', default: true },
        { lang: 'en-IN', name: 'Indian English Enhanced' },
        { lang: 'te-IN', name: 'Telugu Standard', default: true },
        { lang: 'te-IN', name: 'Telugu Natural' },
      ],
      speak: utterance => spoken.push(utterance),
      cancel: () => { cancelled++; },
    },
  };
  const narration = createNarration(host, status => statuses.push(status));
  narration.read('ఏ పంట?', 'te', () => assert.fail('Expected Telugu narration'));
  assert.equal(spoken.at(-1).lang, 'te-IN');
  assert.equal(spoken.at(-1).voice.name, 'Telugu Natural');
  assert.equal(statuses.at(-1), 'speaking');
  narration.read('What crop?', 'en', () => assert.fail('Expected English narration'));
  assert.equal(spoken.at(-1).lang, 'en-IN');
  assert.equal(spoken.at(-1).voice.name, 'Indian English Enhanced');
  assert.equal(cancelled, 1);
  spoken[0].onend();
  assert.equal(statuses.at(-1), 'speaking');
  spoken[1].onend();
  assert.equal(statuses.at(-1), 'waiting');

  let unavailable = 0;
  const silent = createNarration({}, status => statuses.push(status));
  silent.read('ఏ పంట?', 'te', () => { unavailable++; });
  assert.equal(unavailable, 1);
  assert.equal(statuses.at(-1), 'waiting');
});

test('spoken comparison distinguishes an estimate from proceeds before costs', () => {
  const local = { gross: 400000, net: null };
  const total = { gross: 600000, net: null, difference: null };
  assert.deepEqual(comparisonNarration('Punganur', local, total, guidedStrings.en, strings.en), [
    'At Punganur, that’s 6,000 rupees before costs.',
    'Add travel and selling costs for an estimate.',
    'Add local expenses',
  ]);
});

test('Wispr Flow text insertion drives the live guide from place to take-home comparison', async t => {
  const previousWindow = globalThis.window;
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  const prompts = [];
  const entries = [null];
  let position = 0;
  let pop;
  globalThis.window = {
    history: {
      get state() { return entries[position]; },
      pushState(state) { entries.splice(++position, entries.length, state); },
      go(delta) {
        position += delta;
        pop({ state: entries[position] });
      },
    },
    addEventListener(type, listener) { if (type === 'popstate') pop = listener; },
    get SpeechRecognition() { assert.fail('The website must not access speech recognition'); },
    get webkitSpeechRecognition() { assert.fail('The website must not access speech recognition'); },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: {
      getVoices: () => [{ lang: 'en-IN' }, { lang: 'te-IN' }],
      speak(utterance) { prompts.push(utterance); queueMicrotask(() => utterance.onend()); },
      cancel() {},
    },
  };
  const market = { id: 'known', market: 'Nearby', district: 'Hyderabad', state: 'Telangana', date: '2026-11-28',
    grade: 'FAQ', variety: 'Local', paisePerQuintal: 120000 };
  const addedMarkets = [
    ['Second Yard', 78.81, 110000], ['Outer Yard', 79.1, 140000],
    ['Valley Yard', 79.15, 150000], ['Hill Yard', 79.2, 160000],
  ];
  const records = [market, ...addedMarkets.map(([name, , price]) =>
    ({ ...market, id: name, market: name, paisePerQuintal: price }))];
  let priceRows = records;
  let priceStatus = { kind: 'official' };
  let now = Date.parse('2026-11-29T03:13:00.000Z');
  const request = t.mock.method(globalThis, 'fetch', async path => {
    if (path === '/market-locations.json') return Response.json([
      ['Telangana', 'Hyderabad', 'Nearby', 17.4, 78.5],
      ...addedMarkets.map(([name, longitude]) => ['Telangana', 'Hyderabad', name, 17.4, longitude]),
    ]);
    if (path === '/market-directory.json') return Response.json({
      markets: records.map((record, index) => [index + 1, record.state, record.district, record.market]),
    });
    if (path.includes('/api/places')) {
      const query = new URL(path, 'http://localhost').searchParams;
      assert.equal(query.get('suggestions'), '1');
      return Response.json([{
        label: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', latitude: 17.4, longitude: 78.5, approximate: true,
        suggested: query.get('q') === 'Hyderbad',
      }]);
    }
    assert.match(path, /crop=carrot&state=Telangana&source=government/u);
    return Response.json({ ...priceStatus, checkedAt: '2026-11-29T03:12:34.000Z', rows: priceRows });
  });
  let language = 'en';
  const handlers = new Map();
  const element = { dataset: {}, focus() {} };
  const panel = { innerHTML: '', querySelector: () => element, addEventListener: (type, handler) => handlers.set(type, handler) };
  const guide = createGuide({
    panel, getLang: () => language, setLang: () => {}, icon: () => '', action: () => '', clock: () => now,
  });
  t.after(() => guide.close());
  const dictate = async (value, inputType = 'insertFromPaste') => {
    handlers.get('input')({ inputType, data: value, target: { id: 'guide-answer', value } });
    await new Promise(resolve => setImmediate(resolve));
  };

  await guide.start();
  assert.match(panel.innerHTML, /Which village or town/u);
  assert.match(panel.innerHTML, /id="guide-answer"/u);
  assert.match(panel.innerHTML, /data-mode="voice"/u);
  assert.doesNotMatch(panel.innerHTML, /type="submit"/u);
  guide.toggleTyping();
  assert.match(panel.innerHTML, /data-mode="typing"/u);
  assert.match(panel.innerHTML, /type="submit"/u);
  element.value = 'Hyderabad';
  await dictate('Hyderabad');
  assert.match(panel.innerHTML, /Which village or town/u);
  language = 'te';
  guide.languageChanged();
  assert.equal(element.value, 'Hyderabad');
  language = 'en';
  guide.languageChanged();
  guide.toggleTyping();
  assert.match(panel.innerHTML, /data-mode="voice"/u);
  assert.doesNotMatch(panel.innerHTML, /type="submit"/u);
  await dictate('Hyderabad');
  assert.equal(prompts.at(-1).text, 'Which crop are you selling?');
  assert.match(panel.innerHTML, /mandis on the map near Hyderabad/u);
  language = 'te';
  guide.languageChanged();
  assert.equal(prompts.at(-1).lang, 'te-IN');
  assert.match(panel.innerHTML, /id="guide-answer"[^>]*lang="te-IN"/u);
  await dictate('அன்னம்.');
  assert.match(panel.innerHTML, /మీరు ఏ పంట అమ్ముతున్నారు/u);
  assert.match(panel.innerHTML, /Wispr Flow పంపిన జవాబు చదవలేకపోయాం/u);
  assert.doesNotMatch(panel.innerHTML, /அன்னம்|guide-answer-summary/u);
  assert.match(prompts.at(-1).text, /Wispr Flow పంపిన జవాబు/u);
  assert.doesNotMatch(prompts.at(-1).text, /அன்னம்/u);
  await dictate('క్యారెట్', 'insertText');
  assert.match(panel.innerHTML, /క్యారెట్/u);
  assert.doesNotMatch(panel.innerHTML, /Wispr Flow పంపిన జవాబు/u);
  language = 'en';
  guide.languageChanged();
  assert.equal(prompts.at(-1).lang, 'en-IN');
  assert.match(panel.innerHTML, /Check Carrot prices near Hyderabad/u);
  assert.doesNotMatch(panel.innerHTML, /guide-sale-summary/u);
  await dictate('yes', 'insertReplacementText');
  assert.match(panel.innerHTML, /5 price reports/u);
  assert.match(panel.innerHTML, /Second Yard[\s\S]*about 33 km away/u);
  assert.match(panel.innerHTML, /Choose a mandi to compare[\s\S]*See what you could get at the mandi after costs[\s\S]*Hill Yard[\s\S]*Say “option 1”/u);
  assert.match(panel.innerHTML, /Price check completed · <time datetime="2026-11-29T03:12:34.000Z">[^<]*8:42:34[^<]* IST<\/time>/u);
  assert.match(panel.innerHTML, /28 Nov 2026/u);
  assert.equal(prompts.at(-1).text, 'I found no carrot prices for today in this area. Here’s what the mandis reported yesterday. Hill Yard reported 16 rupees per kilo. Valley Yard reported 15 rupees per kilo. Outer Yard reported 14 rupees per kilo. To see what you could take home after costs, say “Hill Yard” or name another mandi from the list. Say “more prices” to hear the next reports.');
  assert.match(panel.innerHTML, /I found no carrot prices for today/u);
  const beforeBack = prompts.length;
  const fetched = request.mock.callCount();
  window.history.go(-1);
  assert.match(panel.innerHTML, /Check Carrot prices near Hyderabad/u);
  window.history.go(1);
  assert.match(panel.innerHTML, /5 price reports/u);
  assert.equal(prompts.length, beforeBack);
  assert.equal(request.mock.callCount(), fetched);
  await dictate('repeat');
  assert.equal(prompts.length, beforeBack + 1);
  language = 'te';
  guide.languageChanged();
  assert.equal(prompts.at(-1).lang, 'te-IN');
  assert.match(prompts.at(-1).text, /^ఈ ప్రాంతంలో ఈరోజు క్యారెట్ ధరలు దొరకలేదు\. నిన్న మండీల్లో నమోదైన ధరలు ఇవి\. Hill Yard మండీలో కిలోకు 16 రూపాయలు నమోదయ్యాయి\./u);
  assert.match(prompts.at(-1).text, /ఖర్చులు పోగా మీకు ఎంత మిగులుతుందో తెలుసుకోవాలంటే “Hill Yard” అని చెప్పండి/u);
  assert.doesNotMatch(prompts.at(-1).text, /AGMARKNET|కిలోమీటర్ల|గ్రేడ్/u);
  language = 'en';
  guide.languageChanged();
  await dictate('more prices');
  assert.match(panel.innerHTML, /5 price reports/u);
  assert.match(prompts.at(-1).text, /Second Yard reported 11 rupees per kilo\./u);
  assert.doesNotMatch(prompts.at(-1).text, /AGMARKNET report|straight line/u);

  guide.changeRadius(50);
  assert.match(panel.innerHTML, /2 price reports/u);
  assert.match(panel.innerHTML, /Second Yard/u);
  assert.doesNotMatch(panel.innerHTML, /Hill Yard/u);
  assert.match(prompts.at(-1).text, /Nearby reported 12 rupees per kilo\./u);
  assert.doesNotMatch(prompts.at(-1).text, /\?\./u);
  assert.match(panel.innerHTML, /FAQ/u);
  guide.changeRadius(100);
  assert.match(panel.innerHTML, /5 price reports/u);
  assert.match(panel.innerHTML, /Second Yard/u);
  await dictate('Nearby', 'insertReplacementText');
  assert.match(prompts.at(-1).text, /The report is from .+2026\. At Nearby, this price is for Local, grade FAQ\. Does that match what you’re selling\?/u);
  for (const answer of ['yes', 'five hundred kilos', 'eight rupees per kg', 'zero', 'six hundred', 'two hundred']) {
    await dictate(answer, 'insertReplacementText');
  }
  assert.match(panel.innerHTML, /₹5,200/u);
  assert.match(panel.innerHTML, /₹4,000/u);
  assert.match(panel.innerHTML, /₹1,200 more at the mandi/u);
  assert.match(panel.innerHTML, /Price details[\s\S]*Weight<\/dt><dd>500 kg[\s\S]*Trader offer<\/dt><dd>₹8 \/ kg[\s\S]*Travel cost<\/dt><dd>₹600/u);
  assert.match(prompts.at(-1).text, /you could take home 5,200 rupees after costs\./u);
  assert.match(prompts.at(-1).text, /^At Nearby,.+From your local trader,.+That’s 1,200 rupees more at the mandi\./u);
  assert.doesNotMatch(prompts.at(-1).text, /AGMARKNET report|The report is from|six hundred|two hundred|full lot|change offer/u);
  assert.match(panel.innerHTML, /id="guide-answer"/u);
  assert.doesNotMatch(panel.innerHTML, /type="submit"/u);
  window.history.go(-1);
  assert.match(panel.innerHTML, /unloading and other selling fees/u);
  window.history.go(1);
  assert.match(panel.innerHTML, /₹1,200 more at the mandi/u);

  guide.close();
  assert.equal(guide.active, false);
  assert.equal(window.history.state, null);
  window.history.go(1);
  assert.match(panel.innerHTML, /Which village or town/u);
  window.history.go(-1);
  assert.equal(guide.active, false);
  priceRows = [...records, { ...market, id: 'alternate', variety: 'Hybrid', grade: 'Grade A', paisePerQuintal: 125000 },
    { ...market, id: 'reference', variety: null, paisePerQuintal: 180000 }];
  await guide.start();
  for (const answer of ['Hyderabad', 'I have 500 kilos of carrots. My trader offered 8 rupees per kilo.']) await dictate(answer);
  assert.match(panel.innerHTML, /Weight · 500 kg[\s\S]*Trader offer · ₹8 \/ kg/u);
  assert.match(prompts.at(-1).text, /Weight: 500 kilos\. Your local offer is 8 rupees per kilo/u);
  await dictate('yes');
  assert.match(panel.innerHTML, /Variety: Local[\s\S]*value="5"[\s\S]*Second Yard[\s\S]*Variety unavailable[\s\S]*value="6"[\s\S]*For reference only[\s\S]*Variety: Hybrid[\s\S]*value="7"/u);
  await dictate('more prices');
  assert.match(prompts.at(-1).text, /Nearby reported 18 rupees per kilo\. For reference only\./u);
  await dictate('option six');
  assert.match(panel.innerHTML, /This report is for reference/u);
  await dictate('more prices');
  assert.match(prompts.at(-1).text, /Nearby reported 12\.5 rupees per kilo/u);
  await dictate('option seven');
  assert.match(prompts.at(-1).text, /At Nearby, this price is for Hybrid, grade Grade A\. Does that match what you’re selling/u);
  await dictate('no');
  await dictate('Nearby');
  assert.match(prompts.at(-1).text, /Nearby has more than one price\..+Option 1 is Local, grade FAQ, at 12 rupees per kilo\./u);
  assert.match(prompts.at(-1).text, /Option 2 was 18 rupees per kilo\. For reference only\. Option 3 is Hybrid, grade Grade A, at 12\.5 rupees per kilo\./u);

  guide.close();
  const liveRequests = request.mock.callCount();
  await guide.start({ practice: true });
  assert.match(panel.innerHTML, /Which village or town[\s\S]*For this practice, say “Madanapalle”/u);
  assert.match(prompts.at(-1).text, /^These prices are fictional\./u);
  await dictate('Madanapalle');
  assert.match(panel.innerHTML, /Which crop are you selling/u);
  await dictate('tomato');
  assert.match(panel.innerHTML, /Check Tomato prices near Madanapalle/u);
  assert.doesNotMatch(panel.innerHTML, /guide-sale-summary/u);
  await dictate('yes');
  assert.match(panel.innerHTML, /Choose a mandi to compare[\s\S]*Punganur[\s\S]*Say “option 2”/u);
  assert.doesNotMatch(panel.innerHTML, /Price check completed/u);
  assert.match(prompts.at(-1).text, /Punganur reported 15 rupees per kilo/u);
  assert.doesNotMatch(prompts.at(-1).text, /today|yesterday/u);
  await dictate('option two');
  assert.match(panel.innerHTML, /Punganur reported Local, grade FAQ/u);
  await dictate('yes');
  assert.match(panel.innerHTML, /How much are you selling/u);
  await dictate('500 kilos');
  assert.match(panel.innerHTML, /local trader offering/u);
  for (const answer of ['8 rupees per kilo', 'zero', 'one thousand rupees', 'two hundred rupees']) await dictate(answer);
  assert.match(panel.innerHTML, /These prices are fictional[\s\S]*₹4,000[\s\S]*₹6,300[\s\S]*₹2,300 more at the mandi/u);
  assert.match(prompts.at(-1).text, /^These prices are fictional\./u);
  await dictate('start over');
  assert.match(panel.innerHTML, /Which village or town/u);
  assert.equal(request.mock.callCount(), liveRequests);
  guide.close();
  await guide.start();
  await dictate('Hyderbad');
  assert.match(panel.innerHTML, /Did you mean this place\?[\s\S]*Option 1\. Hyderabad, Hyderabad, Telangana/u);
  assert.match(prompts.at(-1).text, /Did you mean this place\? Say yes or no\. Option 1\. Hyderabad, Hyderabad, Telangana/u);
  await dictate('repeat');
  assert.match(prompts.at(-1).text, /Did you mean this place/u);
  await dictate('yes');
  assert.match(panel.innerHTML, /Which crop are you selling/u);

  const checkPrices = async (rows, status = { kind: 'official' }) => {
    guide.close();
    priceRows = rows;
    priceStatus = status;
    await guide.start();
    for (const answer of ['Hyderabad', 'carrots', 'yes']) await dictate(answer);
    return prompts.at(-1).text;
  };
  const todays = { ...records[0], date: '2026-11-29' };
  const mixedDays = await checkPrices([todays, records[1]]);
  assert.match(mixedDays, /^Here are today’s reported prices\. Nearby reported 12 rupees per kilo\..+Say “more prices”/u);
  assert.doesNotMatch(mixedDays, /I found no|yesterday|Second Yard/u);
  await dictate('more prices');
  assert.match(prompts.at(-1).text, /^Here’s what the mandis reported yesterday\. Second Yard reported 11 rupees per kilo/u);

  const older = { ...records[0], date: '2026-11-25' };
  assert.match(await checkPrices([older]), /^I found no carrot prices for today or yesterday in this area\. Here are the prices reported on 25 November 2026\./u);
  assert.match(await checkPrices([records[0]], { kind: 'cached' }), /^I couldn’t refresh the prices\. These are saved reports\. Here’s what the mandis reported yesterday\./u);
  assert.match(await checkPrices([records[2]], { kind: 'cached' }), /^I couldn’t refresh the prices\. These are saved reports\./u);
  guide.changeRadius(50);
  assert.match(prompts.at(-1).text, /^I couldn’t refresh the prices\. The saved reports are from mandis farther away\./u);
  assert.match(await checkPrices([], { kind: 'unavailable', reason: 'no-records' }), /^I found no carrot prices for today or earlier within 100 kilometres\./u);
  assert.match(await checkPrices([], { kind: 'unavailable', reason: 'feed-unavailable' }), /^Government prices couldn’t load\. Say “retry”\./u);

  now = Date.parse('2026-11-29T18:31:00.000Z');
  assert.match(await checkPrices([todays]), /^I haven’t checked today’s prices yet\..+reported yesterday\./u);
});
