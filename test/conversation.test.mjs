import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConversation } from '../public/conversation.mjs';
import { createSpeech } from '../public/speech.mjs';
import { crops, demoData } from '../public/domain.mjs';
import { createPriceProvider } from '../agmarknet.mjs';

const provider = createPriceProvider({ key: '' });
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

test('Telugu questions accept a complete sale, ask about missing information and keep the official archive distinct', async () => {
  const flow = guide();
  await turns(flow, [
    ['నాకు టమాటా ఉన్నాయి', 'region'], ['మదనపల్లె దగ్గర', 'scope'], ['అవును', 'unavailable'],
    ['పాత నివేదిక', 'markets'], ['పుంగనూరు', 'marketCheck'], ['అవును', 'quantity'],
    ['ఐదు క్వింటాళ్లు', 'offer'], ['కిలోకు ఎనిమిది రూపాయలు', 'localCosts'], ['సున్నా', 'transport'],
    ['వెయ్యి రూపాయలు', 'selling'], ['రెండు వందల రూపాయలు', 'result'],
  ]);
  assert.equal(flow.state.data.kind, 'snapshot');
  assert.equal(flow.state.row.date, '2023-10-18');
  assert.equal(flow.summary().total.net, 380000);
  assert.equal(flow.summary().total.difference, -20000);
  assert.equal(await flow.answer('ఇంగ్లీష్'), 'en');
});

test('expanded crop vocabulary still requires a real matching report and supports skipping an offer', async () => {
  const flow = guide();
  assert.equal(Object.keys(crops).length, 15);
  await turns(flow, [
    ['I have five quintals of potato near Hyderabad', 'scope'], ['yes', 'unavailable'],
    ['old report', 'markets'], ['option one', 'marketCheck'], ['yes', 'offer'],
    ['skip', 'transport'], ['none', 'selling'], ['no fees', 'result'],
  ]);
  assert.equal(flow.state.lot.crop, 'potato');
  assert.equal(flow.state.data.kind, 'snapshot');
  assert.equal(flow.summary().local.net, null);
  assert.ok(flow.summary().total.net > 0);
  await turns(flow, [['all prices', 'markets'], ['change crop', 'crop'], ['chickpea', 'confirmChange'], ['yes', 'scope'], ['yes', 'unavailable']]);
  assert.equal(flow.state.data.archiveAvailable, false);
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

test('browser speech waits for the question to end and stops recording before accepting the answer', () => {
  const timeline = [];
  let recognizer;
  let utterance;
  class Recognition {
    constructor() { recognizer = this; }
    start() { timeline.push('started'); this.onstart(); }
    abort() { timeline.push('aborted'); }
  }
  const speech = createSpeech({
    SpeechRecognition: Recognition, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: { getVoices: () => [{ lang: 'te-IN' }], speak: value => { utterance = value; }, cancel() {} },
  }, { status: value => timeline.push(value), error: error => assert.fail(error), answer: value => timeline.push(value) });
  speech.ask('ఏ పంట?', 'te-IN', true);
  assert.deepEqual(timeline, ['speaking']);
  assert.equal(utterance.text, 'ఏ పంట?');
  utterance.onend();
  assert.equal(recognizer.lang, 'te-IN');
  const result = [{ transcript: 'వరి' }];
  result.isFinal = true;
  recognizer.onresult({ results: [result] });
  assert.deepEqual(timeline, ['speaking', 'micReady', 'started', 'listening']);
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
