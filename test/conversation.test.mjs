import { readFileSync } from 'node:fs';
import { makeLocationIndex } from '../public/nearby.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConversation } from '../public/conversation.mjs';
import { createSpeech } from '../public/speech.mjs';
import { createGuide } from '../public/guide.mjs';
import { demoData } from '../public/domain.mjs';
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

test('browser speech waits for the question, ignores prompt echoes and closes before accepting an answer', async () => {
  const timeline = [];
  let recognizer;
  let utterance;
  const listening = Promise.withResolvers();
  class Recognition {
    constructor() { recognizer = this; }
    start() { timeline.push('started'); this.onstart(); listening.resolve(); }
    abort() { timeline.push('aborted'); }
  }
  const speech = createSpeech({
    SpeechRecognition: Recognition, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: { getVoices: () => [{ lang: 'te-IN' }], speak: value => { utterance = value; }, cancel() {} },
  }, { status: value => timeline.push(value), error: error => assert.fail(error), answer: value => timeline.push(value) });
  const question = 'మీరు ఏ పంట అమ్ముతున్నారు?';
  speech.ask(question, 'te-IN', true);
  assert.deepEqual(timeline, ['speaking']);
  assert.equal(utterance.text, question);
  utterance.onend();
  assert.equal(recognizer, undefined);
  await listening.promise;
  assert.equal(recognizer.lang, 'te-IN');
  const echo = [{ transcript: question }];
  echo.isFinal = true;
  const echoedTurn = recognizer;
  echoedTurn.onresult({ results: [echo] });
  echoedTurn.onend();
  assert.notEqual(recognizer, echoedTurn);
  assert.ok(!timeline.includes(question));
  const result = [{ transcript: 'వరి' }];
  result.isFinal = true;
  recognizer.onresult({ results: [result] });
  assert.equal(timeline.at(-1), 'listening');
  recognizer.onend();
  assert.equal(timeline.at(-1), 'వరి');
  speech.ask('మళ్లీ చెప్పండి', 'te-IN', true);
  const cancelled = utterance;
  speech.stop();
  cancelled.onend();
  assert.equal(timeline.at(-1), 'speaking');
});

test('recognition denial and missing narration provide independent recovery', () => {
  let instance;
  const messages = [];
  class Recognition {
    constructor() { instance = this; }
    start() { this.onerror({ error: 'not-allowed' }); }
    abort() {}
  }
  const speech = createSpeech({ SpeechRecognition: Recognition }, {
    status: value => messages.push(value), error: value => messages.push(value), answer: () => assert.fail(),
  });
  speech.ask('What crop?', 'en-IN', true, () => messages.push('no voice'));
  instance.onend();
  assert.deepEqual(messages, ['no voice', 'micReady', 'denied']);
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

test('a final microphone result advances once even when the browser omits the end event', async () => {
  let engine;
  const received = Promise.withResolvers();
  const timeline = [];
  class Recognition {
    constructor() { engine = this; }
    start() { this.onstart(); }
    stop() { timeline.push('stopping'); }
    abort() { timeline.push('closed'); }
  }
  const speech = createSpeech({ SpeechRecognition: Recognition }, {
    status() {}, error: value => assert.fail(value),
    answer(value) { timeline.push(value); received.resolve(); },
  });
  speech.ask('', 'en-IN', true);
  const result = [{ transcript: 'tomato' }];
  result.isFinal = true;
  engine.onresult({ results: [result] });
  await received.promise;
  engine.onend();
  assert.deepEqual(timeline, ['stopping', 'closed', 'tomato']);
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
  assert.equal(flow.state.issue, 'tamilTranscript');
  assert.equal(flow.state.lot.crop, '');
  assert.equal(flow.state.lastAnswer, 'கேரட்');
  await turns(flow, [['गाजर', 'crop']]);
  assert.equal(flow.state.issue, 'unsupportedTranscript');
  await turns(flow, [['పదహారు కేజీల క్యారెట్లు. వ్యాపారి కేజీకి పందొమ్మిది రూపాయలు ఇస్తారు.', 'scope']]);
  assert.equal(flow.state.lot.crop, 'carrot');
  assert.equal(flow.state.lot.quantity, '16');
  assert.equal(flow.state.lot.offer, '19');
  await turns(flow, [['yes, சரி', 'scope']]);
  assert.equal(flow.state.issue, 'tamilTranscript');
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


test('the website language selector takes over listening from external dictation and keeps the current sale', async t => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const recognition = [];
  class Recognition {
    start() { recognition.push(this); this.onstart(); }
    abort() { this.closed = true; }
  }
  globalThis.window = { SpeechRecognition: Recognition };
  globalThis.document = { addEventListener() {} };
  t.mock.method(globalThis, 'fetch', async path => Response.json(path.includes('/api/places') ?
    [{ label: 'Hyderabad', latitude: 17.4, longitude: 78.5, approximate: true }] : []));
  const handlers = new Map();
  const element = { dataset: {}, focus() {} };
  const panel = { innerHTML: '', querySelector: () => element, addEventListener: (type, handler) => handlers.set(type, handler) };
  let language = 'en';
  const guide = createGuide({ panel, getLang: () => language, setLang: () => {}, icon: () => '', action: () => '' });
  t.after(() => guide.close());

  await guide.start('wispr');
  assert.match(panel.innerHTML, /Which town or village/u);
  assert.equal(recognition.length, 0);
  handlers.get('input')({ inputType: 'insertFromPaste', target: { id: 'guide-answer', value: 'Hyderabad' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(panel.innerHTML, /What crop are you selling/u);

  language = 'te';
  guide.languageChanged(true);
  assert.equal(recognition.at(-1).lang, 'te-IN');
  assert.match(panel.innerHTML, /ఏ పంట/u);
  assert.doesNotMatch(panel.innerHTML, /id="guide-answer"/u);
  const result = [{ transcript: 'క్యారెట్' }];
  result.isFinal = true;
  recognition.at(-1).onresult({ results: [result] });
  recognition.at(-1).onend();
  await new Promise(resolve => setImmediate(resolve));

  const teluguTurn = recognition.at(-1);
  language = 'en';
  guide.languageChanged(true);
  assert.ok(teluguTurn.closed);
  assert.equal(recognition.at(-1).lang, 'en-IN');
  assert.match(panel.innerHTML, /Check prices for Carrot near Hyderabad/u);
  guide.pause();
  const before = recognition.length;
  language = 'te';
  guide.languageChanged(true);
  assert.equal(recognition.length, before);
});

test('speech recognition reports when the selected language is unavailable', () => {
  const errors = [];
  class Recognition {
    start() { this.onerror({ error: 'language-not-supported' }); }
    abort() {}
  }
  const speech = createSpeech({ SpeechRecognition: Recognition }, {
    status() {}, error: error => errors.push(error), answer() { assert.fail('Unexpected answer'); },
  });
  speech.ask('', 'te-IN', true);
  assert.deepEqual(errors, ['languageUnavailable']);
});
