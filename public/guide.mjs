import { createConversation, marketReadBatches } from './conversation.mjs';
import { comparisonNarration, createNarration, joinNarration } from './speech.mjs';
import { crops, demoData, discoveryGroups, estimateMarket, indiaDate, lotGrams, parseTranscript, priceCheckTime, regions, validateLot } from './domain.mjs';
import { fetchLocationIndex, fetchNearbyPrices, requestDeviceLocation, searchIndiaPlaces, teluguPlaceLabel } from './nearby.mjs';
import { guidedStrings, strings } from './strings.mjs';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const practicePlace = { label: regions.madanapalle.en, labelTe: regions.madanapalle.te };
const practiceDistances = [1, 23, 47];
const money = value => '₹' + number.format(value / 100);
const escape = value => String(value ?? '').replace(/[&<>"']/gu, key => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[key]);

export function createGuide({ panel, getLang, setLang, icon, action, onHistoryChange = () => {}, clock = Date.now }) {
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
  let session;
  const history = window.history;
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
    return wording().distance(Math.round(row.distanceKm));
  }
  function reportDate(value, dateStyle = 'medium') {
    return new Intl.DateTimeFormat(lang() === 'te' ? 'te-IN' : 'en-IN', { dateStyle, timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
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
    const batches = marketReadBatches(list);
    const batch = batches[readPage] ?? [];
    const moreToRead = batches.length > 1;
    const canCompare = list.some(item => item.variety && item.grade);
    const matchingReport = batch.find(item => item.variety && item.grade);
    const exampleMandi = matchingReport && spokenMarketName(marketName(matchingReport));
    const choosePrice = stage === 'marketChoice'
      ? matchingReport ? T.chooseReport(list.indexOf(matchingReport) + 1) : ''
      : exampleMandi ? T.chooseMandi(exampleMandi, batch.some(item =>
        item.variety && item.grade && spokenMarketName(marketName(item)) !== exampleMandi)) : '';
    const priceAction = list.length ? joinNarration([
      choosePrice, !canCompare && (stage === 'markets' ? T.referenceList : T.referenceChoice), moreToRead && T.morePrices,
    ]) : '';
    let priceNote = '';
    let priceDay;
    if (list.length && !tour) {
      const today = indiaDate(new Date(clock()));
      const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
      priceDay = date => date === today ? T.todayPrices : date === yesterday ? T.yesterdayPrices : T.datedPrices(reportDate(date, 'long'));
      if (stage === 'markets') {
        const crop = crops[lot.crop][lang()];
        const latest = list[0].date;
        const checked = Date.parse(data.checkedAt);
        if (data.kind === 'cached') priceNote = T.savedPrices;
        else if (Number.isFinite(checked) && indiaDate(new Date(checked)) < today) priceNote = T.pastCheck;
        else if (data.partial || list.some(item => item.cached)) priceNote = T.incompletePrices;
        else if (latest === yesterday) priceNote = T.noPricesToday(crop);
        else if (latest < yesterday) priceNote = T.noRecentPrices(crop);
      }
    }
    const source = tour ? T.demo : !data || data.kind === 'unavailable' || !['markets', 'marketChoice', 'marketCheck', 'result'].includes(stage) ? '' :
      { demo: T.demo, official: L.officialTitle, cached: L.cachedTitle, snapshot: L.archiveTitle }[data.kind];
    const unavailableReason = data?.rows.length && data.kind === 'cached' ? 'saved-outside-radius' :
      data?.rows.length && (data.partial || data.rows.some(item => item.cached)) ? 'partial-feed' :
      data?.rows.length && nearbyMarkets ? 'no-nearby-reports' :
      data?.rows.length ? 'outside-radius' : data?.reason;
    const emptyResult = stage === 'unavailable' && !tour ? T.nearbyUnavailable(
      unavailableReason, radius, crops[lot.crop][lang()], lot.crop === 'crop-3') : null;
    const invalid = validateLot(lot);
    const weight = invalid.quantity ? '' : lot.quantity + ' ' + L.units[lot.quantityUnit];
    const offer = invalid.offer || flow.state.offerSkipped ? '' : '₹' + lot.offer + ' / ' + L.units[lot.offerUnit];
    const scopeDetails = stage === 'scope' ? [
      weight && T.scopeWeight(lot.quantity + ' ' + T.weightSpoken[lot.quantityUnit]),
      offer && T.scopeOffer(T.rateSpoken(lot.offer, lot.offerUnit)),
    ] : [];
    const scopeEdits = stage === 'scope' ? [T.editCrop, T.editPlace, weight && T.editWeight, offer && T.editOffer].filter(Boolean) : [];
    const placeOptions = ['ambiguousPlace', 'suggestedPlace'].includes(issue) ? flow.state.placeCandidates.map((place, index) =>
      T.placeOption(index + 1, [placeName(place), place.district, place.state].filter(Boolean).join(', '))) : [];
    const question = findingLocation ? T.findingLocation : ({
      scope: () => T.scope(crops[lot.crop][lang()], placeName(origin)),
      region: () => T.askLocation,
      unavailable: () => tour ? T.tourUnavailable : emptyResult.detail,
      markets: () => priceAction,
      marketChoice: () => priceAction,
      marketCheck: () => T.marketCheck(marketName(row), row.variety, row.grade),
      confirmChange: () => {
        const edits = proposal.changes;
        const labels = { localCosts: L.localCosts, transport: T.transportLabel, selling: T.sellingLabel };
        const values = Object.entries(edits).filter(([key]) => !key.endsWith('Unit')).map(([key, value]) => {
          if (key === 'crop' || key === 'region') return (key === 'crop' ? crops : regions)[value][lang()];
          if (key === 'quantity') return value + ' ' + L.units[edits.quantityUnit];
          if (key === 'offer') return T.rateSpoken(value, edits.offerUnit);
          return labels[key] + ' ' + value + ' ' + L.ttsRupees;
        });
        return T.confirmChange(values.join(', '));
      },
    })[stage]?.() ?? T[stage];
    const feedback = !issue ? '' : ({
      unrecognizedCrop: T.unrecognizedCrop, multipleCrops: T.multipleCrops, region: tour ? T.practiceExamples.region : T.liveRegionHelp,
      riceType: T.riceTypeHelp,
      ambiguousPlace: T.ambiguousRegion,
      suggestedPlace: T.suggestedRegion(placeOptions.length),
      placeUnavailable: T.placeUnavailable,
      unsupportedTranscript: T.unsupportedTranscript, confirm: T.scopeHelp, reference: T.reference,
      chooseMarket: priceAction || T.unknown, unknown: T.unknown,
      offer: T.offerHelp, quantity: T.quantityHelp,
      unknownExpense: T.costPending,
    })[issue] || T.amountHelp;
    const grams = lotGrams(lot);
    const grouped = stage === 'markets';
    const prices = list.map((market, index) => ({
      index: index + 1, name: marketName(market),
      comparable: Boolean(market.variety && market.grade),
      variety: market.variety, grade: market.grade, market,
      detail: [!grouped && market.variety, !grouped && market.grade, !grouped && data.kind !== 'demo' && reportDate(market.date),
        market.distanceKm == null ? '' : marketDistance(market), market.approximateMarket && T.marketArea,
        market.cached && L.cachedTitle, (!market.variety || !market.grade) && T.referenceOnly].filter(Boolean).join(' · '),
      rate: number.format(market.paisePerQuintal / 10000),
      gross: grams === null ? null : estimateMarket(market, grams, '', '', null).gross,
    }));
    const pricesByRow = new Map(prices.map(price => [price.market, price]));
    const priceGroups = grouped ? discoveryGroups(list).map(group => ({
      ...group, prices: group.rows.map(market => pricesByRow.get(market)),
    })) : [{ prices }];
    const filters = Boolean(data) && ['markets', 'unavailable'].includes(stage);
    const searchSummary = filters && origin ?
      (tour ? T.practiceRange(radius) : T.searchSummary(radius, placeName(origin), origin.approximate, stage === 'markets')) : '';
    const marketsInRange = nearbyMarkets?.filter(market => market.distanceKm <= radius);
    const marketSummary = ['crop', 'unavailable'].includes(stage) && marketsInRange?.length ?
      T.nearbyMarketSummary(marketsInRange.length, placeName(origin), marketsInRange.slice(0, 3).map(marketName).join(', ')) : '';
    const partial = data?.partial && stage === 'markets';
    const comparisonHint = canCompare ? T.compareIntent : '';
    const example = tour && !issue && !flow.state.editing ? T.practiceExamples[stage] : '';
    const narration = [tour && ['region', 'result'].includes(stage) ? source : ''];
    if (list.length) {
      if (stage === 'markets' && readPage === 0) narration.push(tour ? T.demo : priceNote);
      if (stage === 'marketChoice') narration.push(T.spokenReportsFor(spokenMarketName(prices[0].name)));
      if (priceDay) narration.push(priceDay(batch[0].date));
      for (const market of batch) {
        const price = pricesByRow.get(market);
        narration.push(stage === 'marketChoice' ?
          T.spokenReportOption(price.index, price.variety, price.grade, price.rate) :
          T.mandiReported(spokenMarketName(price.name), price.rate));
        if (!price.comparable) narration.push(T.referenceOnly);
      }
    }
    if (stage === 'marketCheck' && data.kind !== 'demo') {
      if (row.cached || data.kind === 'cached') narration.push(L.cachedTitle);
      narration.push(T.spokenReportDate(reportDate(row.date, 'long')));
    }
    if (stage === 'result') narration.push(...resultText());
    else if (stage === 'marketCheck') narration.push(T.confirmMandi(spokenMarketName(marketName(row)), row.variety, row.grade));
    else narration.push(question);
    if (example) narration.push(example);
    if (stage === 'scope') {
      narration.push(...scopeDetails, T.scopeRead);
      const saleEdits = [weight && T.editWeight, offer && T.editOffer].filter(Boolean);
      if (saleEdits.length) narration.push(T.scopeEdits(saleEdits));
    }
    if (stage === 'offer' && !flow.state.editing) narration.push(T.skipOffer);
    return { question, feedback, source, priceNote, prices, priceGroups, filters, emptyResult, partial, searchSummary, marketSummary,
      canCompare, comparisonHint, example,
      placeOptions, weight, offer, scopeDetails, scopeEdits, narration: joinNarration(narration) };
  }

  function drawStatus() {
    const target = panel.querySelector('#guide-status');
    if (!target) return;
    const T = wording();
    target.dataset.phase = phase;
    target.textContent = typing && phase === 'waiting' ? T.readyTyping : T[phase];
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
    const { question, feedback, source, priceNote, prices, priceGroups, filters, emptyResult, partial, searchSummary, marketSummary,
      canCompare, comparisonHint, example, placeOptions, weight, offer, scopeDetails, scopeEdits } = display();
    const { local, total } = flow.summary();
    const difference = total?.difference;
    const checkTime = !tour && (filters || stage === 'marketCheck' || stage === 'result') ?
      priceCheckTime(data?.checkedAt, lang()) : '';
    const savedTime = row?.cached && ['marketCheck', 'result'].includes(stage) ? priceCheckTime(row.fetchedAt, lang()) : '';
    const priceList = items => `<ol class="guide-prices" start="${items[0].index}">${items.map(item =>
      `<li value="${item.index}"><span class="guide-number" aria-hidden="true">${item.index}</span>
      <span><strong>${escape(item.name)}</strong>${item.detail ? `<small>${escape(item.detail)}</small>` : ''}
      ${item.comparable ? `<small class="guide-option-cue">${escape(T.sayOption(item.index))}</small>` : ''}</span>
      <span class="guide-price"><strong>₹${escape(item.rate)}</strong> <small>${escape(L.perKg)}</small>
      ${item.gross === null ? '' : `<small>${escape(L.gross)} ${escape(money(item.gross))}</small>`}</span></li>`).join('')}</ol>`;
    const inputDetails = stage === 'result' ? [
      [L.quantity, weight], [L.offer, offer],
      [data.kind === 'demo' ? L.exampleRate : L.reportedPrice, '₹' + number.format(row.paisePerQuintal / 10000) + ' ' + L.perKg],
      [L.localCosts, local.cost == null ? '' : money(local.cost)], [T.transportLabel, money(total.travelCost)],
      [T.sellingLabel, money(total.sellingCost)],
    ] : [];
    const answerForm = stage !== 'loading' && !findingLocation ? `<form id="guide-form" class="guide-form" data-mode="${typing ? 'typing' : 'voice'}">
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
      </form>` : '';
    panel.innerHTML = `<div class="guide-top"><span class="guide-label">${icon('mic')}${escape(tour ? T.tour : T.started)}</span>
      <button type="button" class="icon-button guide-exit" data-action="guide-close" aria-label="${escape(T.close)}">${icon('close')}</button></div>
      <div class="guide-content">
      ${source ? `<p class="source-note ${tour ? 'demo-note' : ''}">${escape(source)}</p>` : ''}
      <h1 id="stage-heading" tabindex="-1">${escape(({ result: L.compareTitle,
        markets: canCompare ? T.chooseToCompare : T.nearbyTitle,
        marketChoice: T.reportTitle })[stage] || emptyResult?.title || question)}</h1>
      ${priceNote ? `<p class="field-hint">${escape(priceNote)}</p>` : ''}
      ${comparisonHint ? `<p class="guide-compare-intent">${escape(comparisonHint)}</p>` : ''}
      ${emptyResult ? `<p class="field-hint">${escape(question)}</p>` : ''}
      ${checkTime ? `<p class="field-hint">${escape(L.checkedAt)} · <time datetime="${escape(data.checkedAt)}">${escape(checkTime)}</time></p>` : ''}
      ${savedTime ? `<p class="field-hint">${escape(L.cachedTitle)} · ${escape(L.savedDate)} <time datetime="${escape(row.fetchedAt)}">${escape(savedTime)}</time></p>` : ''}
      ${stage === 'marketCheck' && !tour ? `<p class="field-hint">${escape(T.spokenReportDate(reportDate(row.date)))}</p>` : ''}
      ${marketSummary ? `<p class="field-hint">${escape(marketSummary)}</p>` : ''}
      ${filters ? `<p class="field-hint">${escape(searchSummary)}</p>
        <div class="guide-actions">${[50, 100].map(km => action(T.radiusLabel(km), 'guide-radius', '', 'button outline', 'data-radius="' + km + '" aria-pressed="' + (radius === km) + '"')).join('')}</div>
        ${partial && !priceNote ? `<p class="field-hint">${escape(T.partial)}</p>` : ''}` : ''}
      ${findingLocation ? `<p class="field-hint">${escape(T.locationHint)}</p>${action(T.sayLocation, 'guide-location-skip', 'pin', 'button outline')}` : ''}
      ${example || !findingLocation && stage === 'crop' && !issue ? `<p class="field-hint">${escape(example || T.cropExample)}</p>` : ''}
      ${stage === 'scope' ? `
        ${scopeDetails.some(Boolean) ? `<p class="guide-sale-summary">${[weight && L.quantity + ' · ' + weight, offer && L.offer + ' · ' + offer].filter(Boolean).map(value => `<span>${escape(value)}</span>`).join('')}</p>` : ''}
        <p class="field-hint">${escape(T.scopeRead)} ${escape(T.scopeEdits(scopeEdits))}</p>` : ''}
      ${stage === 'offer' && !flow.state.editing ? `<p class="field-hint">${escape(T.skipOffer)}</p>` : ''}
      ${feedback ? `<p class="guide-message" role="status">${escape(feedback)}</p>` : ''}
      ${issue && issue !== 'unknownExpense' && ['localCosts', 'transport', 'selling'].includes(stage) ? `<p class="field-hint">${escape(T.selectAnother)}</p>` : ''}
      ${placeOptions.length ? `<ul class="guide-place-options">${placeOptions.map(place => `<li>${escape(place)}</li>`).join('')}</ul>` : ''}
      ${languageHelp ? `<a class="dialog-link" href="https://docs.wisprflow.ai/articles/5899191431-flow-is-transcribing-in-the-wrong-language" target="_blank" rel="noopener noreferrer">${escape(T.wisprLanguageHelp)}</a>` : ''}
      ${prices.length ? `
        <p class="field-hint">${escape(question)}${filters ? ' ' + escape(T.radiusVoice) : ''}</p>
        ${answerForm}
        <p class="field-hint guide-price-count">${escape(T.priceCount(prices.length))}</p>
        ${priceGroups.map(group => stage === 'markets' ? `<section class="guide-price-group">
          <h2>${escape(T.groupTitle(group.variety, group.grade, tour ? '' : reportDate(group.date)))}</h2>
          ${priceList(group.prices)}</section>` : priceList(group.prices)).join('')}` : ''}
      ${stage === 'result' && total?.net != null ? `<div class="guide-totals ${[local.net, total.net].some(amount => amount != null && money(amount).length > 11) ? 'guide-wide-totals' : ''}">
        <div><small>${escape(L.trader)}</small><strong>${escape(local.net === null ? '—' : money(local.net))}</strong><small>${escape(local.net === null ? L.noOffer : T.net)}</small></div>
        <div><small>${escape(marketName(row))}</small><strong>${escape(money(total.net))}</strong><small>${escape(T.net)}</small></div></div>
        ${difference == null ? '' : `<p class="guide-difference">${escape(difference === 0 ? L.same : money(Math.abs(difference)) + ' ' + (difference > 0 ? L.more : L.less))}</p>`}
        ${local.net < 0 || total.net < 0 ? `<p class="guide-message">${escape(L.belowZero)}</p>` : ''}
        ${data.kind === 'demo' ? '' : `<p class="field-hint">${escape(T.resultSummary(reportDate(row.date), marketDistance(row)))}</p>`}
        <p class="field-hint">${escape(data.kind === 'demo' ? T.practiceBasis : T.resultBasis + ' ' + L.resultCopy)}</p>
        <details class="price-details guide-breakdown"><summary>${escape(L.breakdown)}${icon('down')}</summary><dl>
          ${inputDetails.filter(([, value]) => value).map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}
        </dl><p class="field-hint">${escape(T.resultEdits(local.net !== null))}</p></details>
        <p class="field-hint">${escape(question)} ${escape(T.selectAnother)}</p>` : ''}
      <p id="guide-audio-error" class="field-hint" role="status" ${audioMissing ? '' : 'hidden'}>${escape(T.noAudio)}</p>
      ${!prices.length ? answerForm : ''}
      </div>`;
    drawStatus();
    if (focus) panel.querySelector('#stage-heading').focus({ preventScroll: true });
  }

  function currentQuestion(text) {
    if (!active || findingLocation || flow.state.stage === 'loading') return;
    if (text === undefined) {
      const { feedback, placeOptions, narration } = display();
      text = feedback ? joinNarration([feedback, ...placeOptions]) : narration;
    }
    if (!muted) speech.read(text, lang(), () => {
      audioMissing = true;
      const note = panel.querySelector('#guide-audio-error');
      if (note) note.hidden = false;
    });
    focusAnswer();
  }

  function saveStep({ replace = false, loading = false } = {}) {
    if (!history) return;
    const previous = session.steps[session.position];
    // Back from an in-flight price check should return to the form that started it.
    const checkpoint = loading ? previous : flow.snapshot();
    if (!replace && (loading || checkpoint.stage !== previous?.stage)) {
      const position = ++session.position;
      history.pushState({ awaazGuide: session.id, position }, '');
      session.steps.length = position + 1;
    }
    session.steps[session.position] = checkpoint;
  }

  function cancelCurrentStep() {
    generation++;
    processing = false;
    findingLocation = false;
    skipDeviceLocation?.();
    skipDeviceLocation = null;
    speech.stop();
  }

  window.addEventListener?.('popstate', event => {
    const marker = event.state;
    const checkpoint = session && marker?.awaazGuide === session.id && session.steps[marker.position];
    if (!active && !checkpoint) return;
    cancelCurrentStep();
    active = Boolean(checkpoint);
    if (checkpoint) session.position = marker.position;
    flow.restore(checkpoint);
    onHistoryChange();
    if (active) {
      render();
      focusAnswer();
    }
  });

  async function start({ practice = false } = {}) {
    if (active) return;
    active = true;
    typing = false;
    tour = practice;
    muted = false;
    audioMissing = false;
    speech.stop();
    flow = tour ? createConversation(crop => {
      const data = demoData('madanapalle', crop);
      return { ...data, rows: data.rows.map((row, index) => ({ ...row, distanceKm: practiceDistances[index] })) };
    }, {
      live: true,
      priceSource: 'demo',
      resolvePlace: text => parseTranscript(text).region === 'madanapalle' ? practicePlace : null,
    }) : createConversation(
      (crop, origin, _source, signal, markets) => index ? fetchNearbyPrices(crop, origin, index, signal, fetch, markets) :
        { kind: 'unavailable', reason: 'location-unavailable', rows: [] },
      { live: true, findMarkets: origin => index?.nearbyMarkets(origin) ?? null, resolvePlace: async text => {
        const matches = await searchIndiaPlaces(text);
        return matches.length ? matches : index?.resolvePlace(text);
      } },
    );
    session = { id: Date.now() + ':' + Math.random(), position: -1, steps: [] };
    saveStep();
    const current = generation;
    if (!tour) {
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
    saveStep({ replace: true });
    render(true);
    currentQuestion();
  }

  function skipLocation() {
    skipDeviceLocation?.();
  }

  function changeRadius(radius) {
    if (!active || !flow.state.data || radius === flow.state.radius) return;
    flow.setRadius(radius);
    saveStep({ replace: true });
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
    const loading = flow.state.stage === 'loading';
    if (loading) {
      saveStep({ loading: true });
      render();
    }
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
      if (result !== 'repeat') saveStep({ replace: loading });
      const { issue, stage } = flow.state;
      const sameIssue = result !== 'repeat' && issue && stage === previousStage && issue === previousIssue;
      const { feedback, placeOptions } = display();
      const clarification = issue ? joinNarration([feedback, ...placeOptions]) : undefined;
      render();
      currentQuestion(sameIssue ? '' : clarification);
    } finally {
      if (current === generation) processing = false;
    }
  }

  panel.addEventListener('input', event => {
    if (typing || event.target.id !== 'guide-answer' || event.isComposing) return;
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
      const draft = !processing && panel.querySelector('#guide-answer')?.value;
      audioMissing = false;
      render();
      if (draft) panel.querySelector('#guide-answer').value = draft;
      currentQuestion();
    },
    close() {
      if (!active) return;
      if (history?.state?.awaazGuide === session.id) {
        history.go(-session.position - 1);
        return;
      }
      cancelCurrentStep();
      active = false;
      flow.reset();
      onHistoryChange();
    },
  };
}
