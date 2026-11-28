import { createConversation } from './conversation.mjs';
import { createSpeech, speechLocale } from './speech.mjs';
import { crops, estimateMarket, lotGrams, regions } from './domain.mjs';
import { fetchLocationIndex, fetchNearbyPrices, requestDeviceLocation, searchIndiaPlaces } from './nearby.mjs';
import { guidedStrings, strings } from './strings.mjs';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const money = value => '₹' + number.format(value / 100);
const escape = value => String(value ?? '').replace(/[&<>"']/gu, key => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[key]);

export function createGuide({ panel, getLang, setLang, icon, action }) {
  let index;
  let tour = false;
  let findingLocation = false;
  let skipDeviceLocation;
  let flow;
  let active = false;
  let mode = '';
  let message = '';
  let audioMissing = false;
  let phase = 'paused';
  let processing = false;
  let generation = 0;
  const lang = getLang;
  const wording = () => guidedStrings[lang()];
  const base = () => strings[lang()];
  const speech = createSpeech(window, {
    status: value => { if (phase !== value) { phase = value; drawStatus(); } },
    error: value => {
      mode = value === 'unsupported' ? 'text' : 'paused';
      message = value;
      render();
      focusAnswer();
    },
    answer: submit,
  });

  function placeName(origin) {
    return (lang() === 'te' && origin?.labelTe) || origin?.label || wording().deviceLocation;
  }

  function marketName(row) { return (lang() === 'te' && row.marketTe) || row.market; }
  function speechMoney(value) { return number.format(value / 100) + ' ' + base().ttsRupees; }
  function reportDate(value) {
    return new Intl.DateTimeFormat(lang() === 'te' ? 'te-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
  }

  function resultText() {
    const { row } = flow.state;
    const { local, total } = flow.summary();
    if (!total || total.net === null) return [];
    const T = wording();
    const L = base();
    const lines = [T.mandiAmount(marketName(row), speechMoney(total.net))];
    if (local.net !== null) lines.push(T.localAmount(speechMoney(local.net)));
    else lines.push(L.noOffer);
    if (total.difference !== null) lines.push(total.difference === 0 ? L.same :
      speechMoney(Math.abs(total.difference)) + ' ' + (total.difference > 0 ? L.more : L.less));
    if (flow.state.data.kind !== 'demo') {
      lines.push(T.reported + ' ' + reportDate(row.date), T.distance(Math.round(row.distanceKm)), L.resultCopy);
    }
    return lines;
  }

  function display() {
    const T = wording();
    const L = base();
    const { stage, lot, row, data, options, candidates, proposal, issue, page, origin, radius } = flow.state;
    const list = stage === 'marketChoice' ? candidates : options;
    const visible = ['markets', 'marketChoice'].includes(stage) ? list.slice(page * 3, page * 3 + 3) : [];
    const source = tour ? T.demo : !data || data.kind === 'unavailable' || !['markets', 'marketChoice', 'marketCheck', 'result'].includes(stage) ? '' :
      { demo: T.demo, official: L.officialTitle, cached: L.cachedTitle, snapshot: L.archiveTitle }[data.kind];
    const question = findingLocation ? T.findingLocation : ({
      scope: () => T.scope(crops[lot.crop][lang()], tour ? regions[lot.region][lang()] : placeName(origin)),
      region: () => T.askLocation,
      unavailable: () => tour ? T.tourUnavailable : T.nearbyUnavailable(data?.reason, radius, crops[lot.crop][lang()]),
      markets: () => T.markets(list.length > 3) + (tour ? '' : ' ' + T.radiusVoice),
      marketChoice: () => T.marketChoice(list.length > 3),
      marketCheck: () => T.marketCheck(marketName(row), row.variety, row.grade),
      confirmChange: () => {
        const edits = proposal.changes;
        const labels = { localCosts: L.localCosts, transport: T.transportLabel, selling: T.sellingLabel };
        const values = Object.entries(edits).filter(([key]) => !key.endsWith('Unit')).map(([key, value]) => {
          if (key === 'crop' || key === 'region') return (key === 'crop' ? crops : regions)[value][lang()];
          if (key === 'quantity') return value + ' ' + L.units[edits.quantityUnit];
          if (key === 'offer') return value + ' ' + L.ttsRupees + ' / ' + L.units[edits.offerUnit];
          return labels[key] + ' ' + value + ' ' + L.ttsRupees;
        });
        return T.confirmChange(values.join(', '));
      },
    })[stage]?.() ?? T[stage];
    const feedback = !issue ? '' : ({
      unrecognizedCrop: tour ? T.cropHelp : T.unrecognizedCrop, multipleCrops: T.multipleCrops, region: T.liveRegionHelp,
      ambiguousPlace: flow.state.placeCandidates.length ? T.ambiguousRegion(
        [...new Set(flow.state.placeCandidates.map(place => [place.district, place.state].filter(Boolean).join(', ')))].slice(0, 3).join('; ')) : T.liveRegionHelp,
      placeUnavailable: T.placeUnavailable,
      tamilTranscript: T.tamilTranscript, unsupportedTranscript: T.unsupportedTranscript, confirm: T.scopeHelp, reference: T.reference,
      chooseMarket: T.chooseMarket, unknown: T.unknown,
      offer: T.offerHelp, quantity: T.quantityHelp,
    })[issue] || T.amountHelp;
    const grams = lotGrams(lot);
    const prices = visible.map((market, index) => ({
      index: page * 3 + index + 1, name: marketName(market),
      detail: [market.variety, market.grade, data.kind !== 'demo' ? reportDate(market.date) : '',
        market.distanceKm == null ? '' : T.distance(Math.round(market.distanceKm)), market.cached ? L.cachedTitle : ''].filter(Boolean).join(' · '),
      rate: number.format(market.paisePerQuintal / 10000),
      gross: grams === null ? null : estimateMarket(market, grams, '', '', null).gross,
    }));
    const filters = !tour && Boolean(data) && ['markets', 'unavailable'].includes(stage);
    const searchSummary = filters && origin ? T.searchSummary(radius, placeName(origin), origin.approximate) : '';
    const narration = [source, searchSummary, data?.partial && filters ? T.partial : ''];
    for (const price of prices) {
      narration.push([T.option + ' ' + price.index, price.name, price.rate + ' ' + L.ttsRupees + ' ' + L.perKg,
        price.detail.replaceAll(' · ', ', '), price.gross === null ? '' : L.gross + ' ' + speechMoney(price.gross)].filter(Boolean).join(', '));
    }
    if (stage === 'result') narration.push(...resultText());
    if (stage === 'crop' && !issue && mode === 'mic') narration.push(T.languageHint);
    narration.push(question);
    return { question, feedback, source, prices, filters, searchSummary, narration: narration.filter(Boolean).join('. ') };
  }

  function drawStatus() {
    const target = panel.querySelector('#guide-status');
    if (!target) return;
    const T = wording();
    const value = mode === 'paused' ? 'paused' : mode === 'text' ? 'waiting' : phase;
    target.dataset.phase = value;
    target.textContent = T[value] || T.waiting;
  }

  function focusAnswer() {
    if (['wispr', 'text'].includes(mode)) panel.querySelector('#guide-answer')?.focus({ preventScroll: true });
  }

  function render(focus = false) {
    if (!active) return;
    const T = wording();
    const L = base();
    const { stage, lastAnswer, row, data, radius, issue } = flow.state;
    const languageHelp = mode === 'wispr' && ['tamilTranscript', 'unsupportedTranscript'].includes(issue);
    const { question, feedback, source, prices, filters, searchSummary } = display();
    const { local, total } = flow.summary();
    const difference = total?.difference;
    panel.innerHTML = `<div class="guide-top"><span class="guide-label">${icon('mic')}${escape(tour ? T.tour : T.started)}</span>
      <button type="button" class="icon-button guide-exit" data-action="guide-close" aria-label="${escape(T.close)}">${icon('close')}</button></div>
      <div class="guide-content">
      ${source ? `<p class="source-note ${tour ? 'demo-note' : ''}">${escape(source)}</p>` : ''}
      <h1 id="stage-heading" tabindex="-1">${escape(({ result: L.compareTitle, markets: tour ? T.practiceTitle : T.nearbyTitle, marketChoice: T.reportTitle })[stage] || question)}</h1>
      ${filters ? `<p class="field-hint">${escape(searchSummary)}</p>
        <div class="guide-actions">${[50, 100].map(km => action(T.radiusLabel(km), 'guide-radius', '', 'button outline', 'data-radius="' + km + '" aria-pressed="' + (radius === km) + '"')).join('')}</div>
        ${data.partial ? `<p class="field-hint">${escape(T.partial)}</p>` : ''}` : ''}
      ${findingLocation ? action(T.sayLocation, 'guide-location-skip', 'pin', 'button outline') : ''}
      ${feedback ? `<p class="guide-message" role="status">${escape(feedback)}</p>` : ''}
      ${languageHelp ? `<a class="dialog-link" href="https://docs.wisprflow.ai/articles/5899191431-flow-is-transcribing-in-the-wrong-language" target="_blank" rel="noopener noreferrer">${escape(T.wisprLanguageHelp)}</a>` : ''}
      ${prices.length ? `<ol class="guide-prices">${prices.map(item => `<li value="${item.index}"><span class="guide-number" aria-hidden="true">${item.index}</span>
        <span><strong>${escape(item.name)}</strong>${item.detail ? `<small>${escape(item.detail)}</small>` : ''}</span>
        <span class="guide-price"><strong>₹${escape(item.rate)}</strong> <small>${escape(L.perKg)}</small>
        ${item.gross === null ? '' : `<small>${escape(L.gross)} ${escape(money(item.gross))}</small>`}</span></li>`).join('')}</ol>
        <p class="field-hint">${escape(T.marketHint + ((stage === 'marketChoice' ? flow.state.candidates : flow.state.options).length > 3 ? ' ' + T.moreHint : ''))}</p>` : ''}
      ${stage === 'result' && total?.net != null ? `<div class="guide-totals ${[local.net, total.net].some(amount => amount != null && money(amount).length > 11) ? 'guide-wide-totals' : ''}">
        <div><small>${escape(L.trader)}</small><strong>${escape(local.net === null ? '—' : money(local.net))}</strong><small>${escape(local.net === null ? L.noOffer : T.net)}</small></div>
        <div><small>${escape(marketName(row))}</small><strong>${escape(money(total.net))}</strong><small>${escape(T.net)}</small></div></div>
        ${difference == null ? '' : `<p class="guide-difference">${escape(difference === 0 ? L.same : money(Math.abs(difference)) + ' ' + (difference > 0 ? L.more : L.less))}</p>`}
        ${data.kind === 'demo' ? '' : `<p class="field-hint">${escape([T.reported + ' ' + reportDate(row.date), T.distance(Math.round(row.distanceKm)), L.resultCopy].join('. '))}</p>`}
        <p class="field-hint">${escape(question)}</p>` : ''}
      <div class="guide-state" ${findingLocation ? 'hidden' : ''}>
        <p id="guide-status" role="status"></p>
        ${lastAnswer ? `<p class="guide-answer-summary"><strong>${escape(T.heard)}:</strong> ${escape(lastAnswer)}</p>` : ''}
      </div>
      ${message ? `<p class="guide-message" role="status">${escape(T[message])}</p>` : ''}
      <p id="guide-audio-error" class="field-hint" role="status" ${audioMissing ? '' : 'hidden'}>${escape(T.noAudio)}</p>
      ${['wispr', 'text'].includes(mode) && stage !== 'loading' && !findingLocation ? `<form id="guide-form" class="guide-form"><p id="guide-wispr-hint" class="field-hint">${escape(mode === 'text' ? T.textHint : T.wisprHint)}</p>
         <label for="guide-answer">${escape(T.answer)}</label><div><input id="guide-answer" type="text" maxlength="300" spellcheck="false" autocomplete="off" aria-describedby="guide-wispr-hint" dir="auto">
         <button class="button outline" type="submit">${escape(T.answer)}</button></div></form>` : ''}
      <div class="guide-actions">${mode === 'mic' && !findingLocation ? action(T.stop, 'guide-stop', 'stop', 'button outline') : ''}
        ${mode === 'paused' && speech.supported ? action(T.resume, 'guide-mic', 'mic', 'button solid') : ''}
        ${mode === 'paused' ? action(T.typeAnswer, 'guide-text', '', 'text-btn') : ''}
        ${tour ? action(T.tourManual, 'example', '', 'text-btn') : ''}
        ${mode !== 'wispr' ? action(T.wispr, 'guide-wispr', '', 'text-btn') : speech.supported ? action(T.useMic, 'guide-mic', 'mic', 'text-btn') : ''}
      </div>
      ${mode === 'mic' ? `<p class="field-hint guide-privacy">${escape(T.hint)}</p>` : ''}
      </div>`;
    drawStatus();
    if (focus) panel.querySelector('#stage-heading').focus({ preventScroll: true });
  }

  function currentQuestion(text = display().narration) {
    if (!active || !mode || mode === 'paused' || findingLocation || flow.state.stage === 'loading') return;
    if (mode === 'text') {
      focusAnswer();
      return;
    }
    speech.ask(text, speechLocale(lang()), mode === 'mic', () => {
      audioMissing = true;
      const note = panel.querySelector('#guide-audio-error');
      if (note) note.hidden = false;
    });
    focusAnswer();
  }

  async function start(nextMode, practice = false) {
    const opening = !active;
    if (opening) {
      active = true;
      tour = practice;
      flow = tour ? createConversation() : createConversation(
        (crop, origin, _source, signal) => index ? fetchNearbyPrices(crop, origin, index, signal) :
          { kind: 'unavailable', reason: 'location-unavailable', rows: [] },
        { live: true, resolvePlace: async text => {
          const matches = await searchIndiaPlaces(text);
          return matches.length ? matches : index?.resolvePlace(text);
        } },
      );
    }
    speech.stop();
    message = nextMode === 'mic' && !speech.supported ? 'unsupported' : '';
    mode = message ? 'text' : nextMode;
    audioMissing = false;
    phase = 'waiting';
    if (!opening) {
      render(true);
      currentQuestion();
      return;
    }
    const current = generation;
    if (tour) {
      const pending = flow.startTour();
      render(true);
      await pending;
    } else {
      findingLocation = true;
      render(true);
      const skip = new Promise(resolve => { skipDeviceLocation = () => resolve(null); });
      const [catalogue, origin] = await Promise.all([
        index || fetchLocationIndex().catch(() => null), Promise.race([requestDeviceLocation(), skip]),
      ]);
      if (current !== generation) return;
      index = catalogue;
      skipDeviceLocation = null;
      findingLocation = false;
      if (origin && index?.statesNear(origin).length) flow.setOrigin(origin);
    }
    if (current !== generation) return;
    render(true);
    currentQuestion();
  }

  function skipLocation() {
    skipDeviceLocation?.();
  }

  function changeRadius(radius) {
    if (!active || tour || !flow.state.data) return;
    flow.setRadius(radius);
    render(true);
    currentQuestion();
  }

  function pause() {
    speech.stop();
    mode = 'paused';
    message = '';
    render(true);
  }

  async function submit(raw) {
    if (!active || findingLocation || processing || !raw.trim()) return;
    const current = generation;
    speech.stop();
    message = '';
    const previousStage = flow.state.stage;
    const previousIssue = flow.state.issue;
    processing = true;
    const pending = flow.answer(raw.slice(0, 300));
    if (flow.state.stage === 'loading') render();
    try {
      const result = await pending;
      if (current !== generation || !active) return;
      if (result === 'stop') return pause();
      if (result === 'en' || result === 'te') return setLang(result);
      const { issue, stage } = flow.state;
      const sameIssue = issue && stage === previousStage && issue === previousIssue;
      const clarification = issue ? display().feedback : undefined;
      render();
      currentQuestion(sameIssue ? '' : clarification);
    } finally {
      if (current === generation) processing = false;
    }
  }

  panel.addEventListener('input', event => {
    if (event.target.id !== 'guide-answer' || event.isComposing) return;
    const wholeAnswer = mode === 'wispr' && event.inputType === 'insertText' &&
      event.data?.length > 1 && event.target.value === event.data;
    if (wholeAnswer || ['insertFromPaste', 'insertReplacementText'].includes(event.inputType)) submit(event.target.value);
  });
  panel.addEventListener('submit', event => {
    if (event.target.id === 'guide-form') {
      event.preventDefault();
      submit(panel.querySelector('#guide-answer').value);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active && mode === 'mic') pause();
  });

  return {
    get active() { return active; },
    start, pause, skipLocation, changeRadius,
    languageChanged(changed) {
      if (changed && speech.supported && (mode === 'wispr' || message === 'languageUnavailable')) {
        mode = 'mic';
        message = '';
      }
      audioMissing = false;
      render();
      currentQuestion();
    },
    close() {
      active = false;
      processing = false;
      findingLocation = false;
      skipDeviceLocation?.();
      skipDeviceLocation = null;
      generation++;
      speech.stop();
      flow?.reset();
    },
  };
}
