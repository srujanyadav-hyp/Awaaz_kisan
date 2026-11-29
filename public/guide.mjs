import { createConversation, marketReadBatchSize } from './conversation.mjs';
import { comparisonNarration, createNarration, joinNarration } from './speech.mjs';
import { crops, estimateMarket, lotGrams, regions } from './domain.mjs';
import { fetchLocationIndex, fetchNearbyPrices, requestDeviceLocation, searchIndiaPlaces, teluguPlaceLabel } from './nearby.mjs';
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
  let typing = false;
  let muted = false;
  let audioMissing = false;
  let phase = 'waiting';
  let processing = false;
  let generation = 0;
  const lang = getLang;
  const wording = () => guidedStrings[lang()];
  const base = () => strings[lang()];
  const speech = createNarration(window, value => {
    if (phase !== value) {
      phase = value;
      drawStatus();
    }
  });

  function placeName(origin) {
    return (lang() === 'te' && (origin?.labelTe || teluguPlaceLabel(origin?.label))) ||
      origin?.label || wording().deviceLocation;
  }

  function marketName(row) { return (lang() === 'te' && row.marketTe) || row.market; }
  function spokenMarketName(name) { return name.replace(/\s+APMC\s*$/iu, ''); }
  function marketDistance(row) {
    const T = wording();
    return row.approximateMarket ? T.marketArea : T.distance(Math.round(row.distanceKm));
  }
  function reportDate(value) {
    return new Intl.DateTimeFormat(lang() === 'te' ? 'te-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
  }

  function resultText() {
    const { row } = flow.state;
    const { local, total } = flow.summary();
    if (!total || total.net === null) return [];
    const L = base();
    const lines = comparisonNarration(spokenMarketName(marketName(row)), local, total, wording(), L);
    if (flow.state.data.kind !== 'demo') lines.push(L.resultCopy);
    return lines;
  }

  function display() {
    const T = wording();
    const L = base();
    const { stage, lot, row, data, options, candidates, proposal, issue, readPage, origin, radius, nearbyMarkets } = flow.state;
    const list = stage === 'marketChoice' ? candidates : stage === 'markets' ? options : [];
    const moreToRead = list.length > marketReadBatchSize;
    const source = tour ? T.demo : !data || data.kind === 'unavailable' || !['markets', 'marketChoice', 'marketCheck', 'result'].includes(stage) ? '' :
      { demo: T.demo, official: L.officialTitle, cached: L.cachedTitle, snapshot: L.archiveTitle }[data.kind];
    const unavailableReason = data?.rows.length && data.partial ? 'partial-feed' :
      data?.rows.length && nearbyMarkets ? 'no-nearby-reports' :
      data?.rows.length ? 'outside-radius' : data?.reason;
    const emptyResult = stage === 'unavailable' && !tour ? T.nearbyUnavailable(
      unavailableReason, radius, crops[lot.crop][lang()], lot.crop === 'crop-3') : null;
    const question = findingLocation ? T.findingLocation : ({
      scope: () => T.scope(crops[lot.crop][lang()], tour ? regions[lot.region][lang()] : placeName(origin)),
      region: () => T.askLocation,
      unavailable: () => tour ? T.tourUnavailable : emptyResult.detail,
      markets: () => T.markets(moreToRead) + (!tour && readPage === 0 ? ' ' + T.radiusVoice : ''),
      marketChoice: () => T.marketChoice(moreToRead),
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
      riceType: T.riceTypeHelp,
      ambiguousPlace: flow.state.placeCandidates.length ? T.ambiguousRegion(
        [...new Set(flow.state.placeCandidates.map(place => [place.district, place.state].filter(Boolean).join(', ')))].slice(0, 3).join('; ')) : T.liveRegionHelp,
      placeUnavailable: T.placeUnavailable,
      unsupportedTranscript: T.unsupportedTranscript, confirm: T.scopeHelp, reference: T.reference,
      chooseMarket: T.chooseMarket, unknown: T.unknown,
      offer: T.offerHelp, quantity: T.quantityHelp,
    })[issue] || T.amountHelp;
    const grams = lotGrams(lot);
    const prices = list.map((market, index) => ({
      index: index + 1, name: marketName(market),
      distance: market.distanceKm == null ? '' : marketDistance(market),
      variety: market.variety, grade: market.grade,
      detail: [market.variety, market.grade, data.kind !== 'demo' ? reportDate(market.date) : '',
        market.distanceKm == null ? '' : marketDistance(market), market.cached ? L.cachedTitle : ''].filter(Boolean).join(' · '),
      rate: number.format(market.paisePerQuintal / 10000),
      gross: grams === null ? null : estimateMarket(market, grams, '', '', null).gross,
    }));
    const filters = !tour && Boolean(data) && ['markets', 'unavailable'].includes(stage);
    const searchSummary = filters && origin ? T.searchSummary(radius, placeName(origin), origin.approximate, stage === 'markets') : '';
    const marketsInRange = nearbyMarkets?.filter(market => market.distanceKm <= radius);
    const marketSummary = ['crop', 'unavailable'].includes(stage) && marketsInRange?.length ?
      T.nearbyMarketSummary(marketsInRange.length, placeName(origin), marketsInRange.slice(0, 3).map(marketName).join(', ')) : '';
    const partial = data?.partial && stage === 'markets';
    const firstBatch = stage === 'markets' && readPage === 0;
    const narration = [firstBatch || (tour && stage === 'result') ? source : '',
      firstBatch && filters ? T.spokenRange(radius) : '', firstBatch && partial ? T.partial : ''];
    if (stage === 'marketChoice') narration.push(T.spokenReportsFor(spokenMarketName(prices[0].name)));
    const readStart = readPage * marketReadBatchSize;
    for (const price of prices.slice(readStart, readStart + marketReadBatchSize)) {
      if (stage === 'marketChoice') {
        narration.push(T.spokenReportOption(price.index, price.variety || L.noVariety, price.grade || L.noGrade, price.rate));
      } else {
        narration.push(T.spokenPrice(price.index, spokenMarketName(price.name), price.rate, price.distance));
      }
    }
    if (stage === 'marketCheck' && data.kind !== 'demo') {
      if (row.cached) narration.push(L.cachedTitle);
      narration.push(T.spokenReportDate(reportDate(row.date)));
    }
    if (stage === 'result') narration.push(...resultText());
    narration.push(question);
    return { question, feedback, source, prices, filters, emptyResult, partial, searchSummary, marketSummary, narration: joinNarration(narration) };
  }

  function drawStatus() {
    const target = panel.querySelector('#guide-status');
    if (!target) return;
    const T = wording();
    target.dataset.phase = phase;
    target.textContent = T[phase];
  }

  function focusAnswer() {
    panel.querySelector('#guide-answer')?.focus({ preventScroll: true });
  }

  function render(focus = false) {
    if (!active) return;
    const T = wording();
    const L = base();
    const { stage, lastAnswer, row, data, radius, issue } = flow.state;
    const languageHelp = issue === 'unsupportedTranscript';
    const { question, feedback, source, prices, filters, emptyResult, partial, searchSummary, marketSummary } = display();
    const { local, total } = flow.summary();
    const difference = total?.difference;
    panel.innerHTML = `<div class="guide-top"><span class="guide-label">${icon('mic')}${escape(tour ? T.tour : T.started)}</span>
      <button type="button" class="icon-button guide-exit" data-action="guide-close" aria-label="${escape(T.close)}">${icon('close')}</button></div>
      <div class="guide-content">
      ${source ? `<p class="source-note ${tour ? 'demo-note' : ''}">${escape(source)}</p>` : ''}
      <h1 id="stage-heading" tabindex="-1">${escape(({ result: L.compareTitle, markets: tour ? T.practiceTitle : T.nearbyTitle, marketChoice: T.reportTitle })[stage] || emptyResult?.title || question)}</h1>
      ${emptyResult ? `<p class="field-hint">${escape(question)}</p>` : ''}
      ${marketSummary ? `<p class="field-hint">${escape(marketSummary)}</p>` : ''}
      ${filters ? `<p class="field-hint">${escape(searchSummary)}</p>
        <div class="guide-actions">${[50, 100].map(km => action(T.radiusLabel(km), 'guide-radius', '', 'button outline', 'data-radius="' + km + '" aria-pressed="' + (radius === km) + '"')).join('')}</div>
        ${partial ? `<p class="field-hint">${escape(T.partial)}</p>` : ''}` : ''}
      ${findingLocation ? action(T.sayLocation, 'guide-location-skip', 'pin', 'button outline') : ''}
      ${feedback ? `<p class="guide-message" role="status">${escape(feedback)}</p>` : ''}
      ${languageHelp ? `<a class="dialog-link" href="https://docs.wisprflow.ai/articles/5899191431-flow-is-transcribing-in-the-wrong-language" target="_blank" rel="noopener noreferrer">${escape(T.wisprLanguageHelp)}</a>` : ''}
      ${prices.length ? `<p class="field-hint">${escape(T.priceCount(prices.length))}</p>
        <ol class="guide-prices">${prices.map(item => `<li value="${item.index}"><span class="guide-number" aria-hidden="true">${item.index}</span>
        <span><strong>${escape(item.name)}</strong>${item.detail ? `<small>${escape(item.detail)}</small>` : ''}</span>
        <span class="guide-price"><strong>₹${escape(item.rate)}</strong> <small>${escape(L.perKg)}</small>
        ${item.gross === null ? '' : `<small>${escape(L.gross)} ${escape(money(item.gross))}</small>`}</span></li>`).join('')}</ol>
        <p class="field-hint">${escape(stage === 'marketChoice' ? T.chooseReportHint : T.marketHint)}</p>` : ''}
      ${stage === 'result' && total?.net != null ? `<div class="guide-totals ${[local.net, total.net].some(amount => amount != null && money(amount).length > 11) ? 'guide-wide-totals' : ''}">
        <div><small>${escape(L.trader)}</small><strong>${escape(local.net === null ? '—' : money(local.net))}</strong><small>${escape(local.net === null ? L.noOffer : T.net)}</small></div>
        <div><small>${escape(marketName(row))}</small><strong>${escape(money(total.net))}</strong><small>${escape(T.net)}</small></div></div>
        ${difference == null ? '' : `<p class="guide-difference">${escape(difference === 0 ? L.same : money(Math.abs(difference)) + ' ' + (difference > 0 ? L.more : L.less))}</p>`}
        ${data.kind === 'demo' ? '' : `<p class="field-hint">${escape([T.reported + ' ' + reportDate(row.date), marketDistance(row), L.resultCopy].join('. '))}</p>`}
        <p class="field-hint">${escape(question)}</p>` : ''}
      <p id="guide-audio-error" class="field-hint" role="status" ${audioMissing ? '' : 'hidden'}>${escape(T.noAudio)}</p>
      ${stage !== 'loading' && !findingLocation ? `<form id="guide-form" class="guide-form" data-mode="${typing ? 'typing' : 'voice'}">
        <div class="guide-dictation">
          <p id="guide-status" role="status"></p>
          <p id="guide-answer-hint" class="field-hint">${escape(typing ? T.typingHint : T.wisprHint)}</p>
          <label for="guide-answer"${typing ? '' : ' class="sr-only"'}>${escape(typing ? T.answer : T.dictateAnswer)}</label>
          <div class="guide-answer-field">
            <input id="guide-answer" type="text" maxlength="300" lang="${lang() === 'te' ? 'te-IN' : 'en-IN'}" spellcheck="false" autocomplete="off" aria-describedby="guide-answer-hint" dir="auto">
            ${typing ? `<button class="button outline" type="submit">${escape(T.answer)}</button>` : ''}
          </div>
        </div>
        <div class="guide-answer-tools">
          ${lastAnswer ? `<p class="guide-answer-summary"><strong>${escape(T.heard)}:</strong> <bdi class="notranslate" translate="no">${escape(lastAnswer)}</bdi></p>` : ''}
          ${action(typing ? T.voiceInstead : T.typeInstead, 'guide-input-mode', '', 'text-btn')}
        </div>
      </form>` : ''}
      ${tour ? `<div class="guide-actions">${action(T.tourManual, 'example', '', 'text-btn')}</div>` : ''}
      </div>`;
    drawStatus();
    if (focus) panel.querySelector('#stage-heading').focus({ preventScroll: true });
  }

  function currentQuestion(text = display().narration) {
    if (!active || findingLocation || flow.state.stage === 'loading') return;
    if (!muted) speech.read(text, lang(), () => {
      audioMissing = true;
      const note = panel.querySelector('#guide-audio-error');
      if (note) note.hidden = false;
    });
    focusAnswer();
  }

  async function start({ practice = false } = {}) {
    if (active) return;
    active = true;
    typing = false;
    tour = practice;
    muted = false;
    audioMissing = false;
    speech.stop();
    flow = tour ? createConversation() : createConversation(
      (crop, origin, _source, signal, markets) => index ? fetchNearbyPrices(crop, origin, index, signal, fetch, markets) :
        { kind: 'unavailable', reason: 'location-unavailable', rows: [] },
      { live: true, findMarkets: origin => index?.nearbyMarkets(origin) ?? null, resolvePlace: async text => {
        const matches = await searchIndiaPlaces(text);
        return matches.length ? matches : index?.resolvePlace(text);
      } },
    );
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

  function toggleTyping() {
    if (!active || processing || findingLocation || flow.state.stage === 'loading') return;
    const draft = panel.querySelector('#guide-answer').value;
    typing = !typing;
    render();
    panel.querySelector('#guide-answer').value = draft;
    focusAnswer();
  }

  async function submit(raw) {
    if (!active || findingLocation || processing || !raw.trim()) return;
    const current = generation;
    speech.stop();
    const previousStage = flow.state.stage;
    const previousIssue = flow.state.issue;
    processing = true;
    const pending = flow.answer(raw.slice(0, 300));
    if (flow.state.stage === 'loading') render();
    try {
      const result = await pending;
      if (current !== generation || !active) return;
      if (result === 'stop') {
        muted = true;
        render();
        focusAnswer();
        return;
      }
      if (result === 'repeat') {
        muted = false;
        audioMissing = false;
      }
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
    const wholeAnswer = event.inputType === 'insertText' &&
      event.data?.length > 1 && event.target.value === event.data;
    if (wholeAnswer || ['insertFromPaste', 'insertReplacementText'].includes(event.inputType)) submit(event.target.value);
  });
  panel.addEventListener('submit', event => {
    if (event.target.id === 'guide-form') {
      event.preventDefault();
      submit(panel.querySelector('#guide-answer').value);
    }
  });
  return {
    get active() { return active; },
    start, skipLocation, changeRadius, toggleTyping,
    languageChanged() {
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
