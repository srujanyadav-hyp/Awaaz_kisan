import { createConversation } from './conversation.mjs';
import { createSpeech } from './speech.mjs';
import { crops, estimateMarket, lotGrams, regions } from './domain.mjs';
import { guidedStrings, strings } from './strings.mjs';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const money = value => '₹' + number.format(value / 100);
const escape = value => String(value ?? '').replace(/[&<>"']/gu, key => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[key]);

export function createGuide({ panel, getLang, setLang, icon, action }) {
  const flow = createConversation();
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
    error: value => { mode = value === 'unsupported' ? 'wispr' : 'paused'; message = value; render(); if (mode === 'wispr') focusAnswer(); },
    answer: submit,
  });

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
    if (flow.state.data.kind !== 'demo') lines.push(T.reported + ' ' + reportDate(row.date), L.resultCopy);
    return lines;
  }

  function display() {
    const T = wording();
    const L = base();
    const { stage, lot, row, data, options, candidates, proposal, issue, page } = flow.state;
    const list = stage === 'marketChoice' ? candidates : options;
    const visible = ['markets', 'marketChoice'].includes(stage) ? list.slice(page * 3, page * 3 + 3) : [];
    const source = !data || data.kind === 'unavailable' || !['markets', 'marketChoice', 'marketCheck', 'result'].includes(stage) ? '' :
      { demo: T.demo, official: L.officialTitle, cached: L.cachedTitle, snapshot: L.archiveTitle }[data.kind];
    const question = ({
      scope: () => T.scope(crops[lot.crop][lang()], regions[lot.region][lang()]),
      unavailable: () => T.unavailable(Boolean(data?.archiveAvailable)),
      markets: () => T.markets(list.length > 3),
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
      crop: T.cropHelp, region: T.regionHelp, confirm: T.scopeHelp, reference: T.reference,
      chooseMarket: T.chooseMarket, unknown: T.unknown,
      offer: T.offerHelp, quantity: T.quantityHelp,
    })[issue] || T.amountHelp;
    const grams = lotGrams(lot);
    const prices = visible.map((market, index) => ({
      index: page * 3 + index + 1, name: marketName(market),
      detail: [market.variety, market.grade, data.kind !== 'demo' ? reportDate(market.date) : ''].filter(Boolean).join(' · '),
      rate: number.format(market.paisePerQuintal / 10000),
      gross: grams === null ? null : estimateMarket(market, grams, '', '', null).gross,
    }));
    const narration = [source];
    for (const price of prices) {
      narration.push([T.option + ' ' + price.index, price.name, price.rate + ' ' + L.ttsRupees + ' ' + L.perKg,
        price.detail.replaceAll(' · ', ', '), price.gross === null ? '' : L.gross + ' ' + speechMoney(price.gross)].filter(Boolean).join(', '));
    }
    if (stage === 'result') narration.push(...resultText());
    if (stage === 'crop' && !issue && mode === 'mic') narration.push(T.languageHint);
    narration.push(question);
    return { question, feedback, source, prices, narration: narration.filter(Boolean).join('. ') };
  }

  function drawStatus() {
    const target = panel.querySelector('#guide-status');
    if (!target) return;
    const T = wording();
    const value = mode === 'paused' ? 'paused' : phase;
    target.dataset.phase = value;
    target.textContent = T[value] || T.waiting;
  }

  function focusAnswer() {
    if (mode === 'wispr') panel.querySelector('#guide-answer')?.focus({ preventScroll: true });
  }

  function render(focus = false) {
    if (!active) return;
    const T = wording();
    const L = base();
    const { stage, lastAnswer, row, data } = flow.state;
    const { question, feedback, source, prices } = display();
    const { local, total } = flow.summary();
    const difference = total?.difference;
    panel.innerHTML = `<div class="guide-top"><span class="guide-label">${icon('mic')}${escape(T.started)}</span>
      <button type="button" class="icon-button guide-exit" data-action="guide-close" aria-label="${escape(T.close)}">${icon('close')}</button></div>
      <div class="guide-content">
      ${source ? `<p class="source-note ${data.kind === 'demo' ? 'demo-note' : ''}">${escape(source)}</p>` : ''}
      <h1 id="stage-heading" tabindex="-1">${escape(stage === 'result' ? L.compareTitle : question)}</h1>
      ${feedback ? `<p class="guide-message" role="status">${escape(feedback)}</p>` : ''}
      ${prices.length ? `<ol class="guide-prices">${prices.map(item => `<li value="${item.index}"><span class="guide-number" aria-hidden="true">${item.index}</span>
        <span><strong>${escape(item.name)}</strong>${item.detail ? `<small>${escape(item.detail)}</small>` : ''}</span>
        <span class="guide-price"><strong>₹${escape(item.rate)}</strong> <small>${escape(L.perKg)}</small>
        ${item.gross === null ? '' : `<small>${escape(L.gross)} ${escape(money(item.gross))}</small>`}</span></li>`).join('')}</ol>` : ''}
      ${stage === 'result' && total?.net != null ? `<div class="guide-totals ${[local.net, total.net].some(amount => amount != null && money(amount).length > 11) ? 'guide-wide-totals' : ''}">
        <div><small>${escape(L.trader)}</small><strong>${escape(local.net === null ? '—' : money(local.net))}</strong><small>${escape(local.net === null ? L.noOffer : T.net)}</small></div>
        <div><small>${escape(marketName(row))}</small><strong>${escape(money(total.net))}</strong><small>${escape(T.net)}</small></div></div>
        ${difference == null ? '' : `<p class="guide-difference">${escape(difference === 0 ? L.same : money(Math.abs(difference)) + ' ' + (difference > 0 ? L.more : L.less))}</p>`}
        ${data.kind === 'demo' ? '' : `<p class="field-hint">${escape(T.reported + ' ' + reportDate(row.date) + '. ' + L.resultCopy)}</p>`}
        <p class="field-hint">${escape(question)}</p>` : ''}
      <div class="guide-state">
        <p id="guide-status" role="status"></p>
        ${lastAnswer ? `<p class="guide-answer-summary"><strong>${escape(T.heard)}:</strong> ${escape(lastAnswer)}</p>` : ''}
      </div>
      ${message ? `<p class="guide-message" role="status">${escape(T[message])}</p>` : ''}
      <p id="guide-audio-error" class="field-hint" role="status" ${audioMissing ? '' : 'hidden'}>${escape(T.noAudio)}</p>
      ${mode === 'wispr' && stage !== 'loading' ? `<form id="guide-form" class="guide-form"><p id="guide-wispr-hint" class="field-hint">${escape(T.wisprHint)}</p>
         <label for="guide-answer">${escape(T.answer)}</label><div><input id="guide-answer" type="text" maxlength="300" spellcheck="false" autocomplete="off" aria-describedby="guide-wispr-hint" dir="auto">
         <button class="button outline" type="submit">${escape(T.answer)}</button></div></form>` : ''}
      <div class="guide-actions">${mode === 'mic' ? action(T.stop, 'guide-stop', 'stop', 'button outline') : ''}
        ${mode === 'paused' && speech.supported ? action(T.resume, 'guide-mic', 'mic', 'button solid') : ''}
        ${mode !== 'wispr' ? action(T.wispr, 'guide-wispr', '', 'text-btn') : speech.supported ? action(T.useMic, 'guide-mic', 'mic', 'text-btn') : ''}
      </div>
      ${mode === 'mic' ? `<p class="field-hint guide-privacy">${escape(T.hint)}</p>` : ''}
      </div>`;
    drawStatus();
    if (focus) panel.querySelector('#stage-heading').focus({ preventScroll: true });
  }

  function currentQuestion(text = display().narration) {
    if (!active || !mode || mode === 'paused' || flow.state.stage === 'loading') return;
    speech.ask(text, lang() === 'te' ? 'te-IN' : 'en-IN', mode === 'mic', () => {
      audioMissing = true;
      const note = panel.querySelector('#guide-audio-error');
      if (note) note.hidden = false;
    });
    focusAnswer();
  }

  function start(nextMode) {
    if (!active) {
      active = true;
      flow.reset();
    }
    speech.stop();
    message = nextMode === 'mic' && !speech.supported ? 'unsupported' : '';
    mode = message ? 'wispr' : nextMode;
    audioMissing = false;
    phase = 'waiting';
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
    if (!active || processing || !raw.trim()) return;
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
    if (event.target.id === 'guide-answer' && ['insertFromPaste', 'insertReplacementText'].includes(event.inputType)) {
      submit(event.target.value);
    }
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
    start, pause,
    languageChanged() { render(); currentQuestion(); },
    close() {
      active = false;
      processing = false;
      generation++;
      speech.stop();
      flow.reset();
    },
  };
}
