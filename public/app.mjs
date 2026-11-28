import { crops, regions, sample, snapshotExample, snapshotURL, officialSource, demoData, parseTranscript, validateLot, calculateLocal, estimateMarket, fixed, groupRows, units } from './domain.mjs';
import { strings } from './strings.mjs';

const by = id => document.getElementById(id);
const e = value => String(value ?? '').replace(/[&<>"']/gu, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const paths = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/>',
  waveform: '<path d="M2 12h2m3-4v8m5-13v18m5-13v8m3-4h2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4m.1 3h.01"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chart: '<path d="M3 3v17h18M8 15v-4m5 4V7m5 8V4"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  sheet: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7"/>',
  edit: '<path d="m13 6 5 5M4 20l5-1L20 8a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01m4 0h.01m4 0h.01m4 0h.01m-12 4h.01m4 0h.01m4 0h.01m4 0h.01M8 16h8"/>',
  sound: '<path d="M3 9v6h4l5 4V5L7 9H3zm13 0a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18m-9-9a14 14 0 0 1 0 18m0-18a14 14 0 0 0 0 18"/>',
  spark: '<path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/>',
};
const icon = name => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const action = (text, name, symbol = '', cls = 'text-btn', more = '') =>
  `<button class="${cls}" type="button" data-action="${name}" ${more}>${symbol ? icon(symbol) : ''}<span>${e(text)}</span></button>`;

let savedLanguage;
try { savedLanguage = localStorage.getItem('awaaz-language'); } catch { /* Storage is optional. */ }
let lang = savedLanguage === 'te' ? 'te' : 'en';
let L = strings[lang];
let step = 0;
let transcript = '';
let transcriptUsed = false;
let editing = false;
let lot = parseTranscript('');
let errors = {};
let offerError = false;
let offerDraft = null;
let govConfigured = false;
let priceSource = 'government';
let dataset = null;
let selectedGroup = '';
let fetchVersion = 0;
let speaking = null;
let voiceMessage = '';
const costs = new Map();
const costDrafts = new Map();
const openCosts = new Set();
const format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
const moneyFormats = [0, 2].map(digits => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: digits,
}));
const money = value => moneyFormats[value % 100 === 0 ? 0 : 1].format(value / 100);
const dateLabel = date => new Intl.DateTimeFormat(lang === 'te' ? 'te-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
const number = value => format.format(value);
const fieldId = field => 'lot-' + field;

function header() {
  const mode = dataset?.kind === 'demo' ? L.prototype : govConfigured && dataset?.kind !== 'snapshot' ? L.connected : L.archive;
  by('header').innerHTML = `<div class="shell nav">
    <a class="brand" href="#top" aria-label="${e(L.app)}" data-action="top"><img src="/assets/mark.svg" width="43" height="43" alt=""><span><strong>${e(L.app)}</strong><small lang="${lang === 'en' ? 'te' : 'en'}">${e(L.appLocal)}</small></span></a>
    <nav aria-label="${e(L.navCompare)}" class="nav-links">
      <a class="current" href="#workspace">${e(L.navCompare)}</a>
      ${action(L.navGuide, 'flow')}
    </nav>
    <div class="nav-actions">
      ${action(mode, 'data', 'sheet', 'mode')}
      <div class="language" role="group" aria-label="${e(L.lang)}">
        <button type="button" lang="en" data-action="en" aria-pressed="${lang === 'en'}">EN</button>
        <button type="button" lang="te" data-action="te" aria-pressed="${lang === 'te'}">తెలుగు</button>
      </div>
    </div>
  </div>`;
}

function hero() {
  by('hero').innerHTML = `<img class="hero-image" src="/assets/tomato-harvest.jpg" width="1700" height="567" alt="${e(L.heroAlt)}" fetchpriority="high">
    <div class="hero-copy">
      <p class="hero-tag">${icon('waveform')}${e(L.heroTag)}</p>
      <h1 id="hero-title">${e(L.heroFirst)} <em>${e(L.heroAccent)}</em></h1>
      <p class="hero-body">${e(L.heroBody)}</p>
    </div>`;
}

function footer() {
  by('footer').innerHTML = `<span>${e(L.footer)}</span>${action(L.sourceLink, 'data', 'sheet')}`;
}

function steps() {
  return `<ol class="steps">${L.steps.map((label, index) => `<li class="${index < step ? 'done' : ''}" ${index === step ? 'aria-current="step"' : ''}><span class="step-icon" aria-hidden="true">${index < step ? icon('check') : index + 1}</span><span>${e(label)}</span></li>`).join('')}</ol>`;
}

function dictation() {
  return `${steps()}
    <div class="section-head">
      <h2 id="stage-heading" tabindex="-1">${e(L.askTitle)}</h2>
      <p>${e(L.askCopy)}</p>
    </div>
    <div class="dictation-box">
      <div class="dictation-label"><label for="transcript">${e(L.transcript)}</label>
      ${action(L.sampleButton, 'sample', 'spark', 'text-btn sample-button')}</div>
      <textarea id="transcript" rows="3" maxlength="1200" aria-describedby="flow-hint" placeholder="${e(L.transcriptHint)}" ${transcript ? 'dir="auto"' : ''}>${e(transcript)}</textarea>
      <div class="dictation-bar">
        ${action(L.focus, 'focus', 'mic', 'button dictate')}
        <span id="flow-hint">${e(L.flowHint)}</span>
        ${action(L.how, 'flow', 'help', 'text-btn flow-mobile')}
      </div>
    </div>
    <div class="primary-actions">
      ${action(L.review, 'review', 'check', 'button solid', 'id="review-button"' + (transcript.trim() ? '' : ' disabled'))}
      ${action(L.manual, 'manual', 'keyboard')}
    </div>`;
}

function sourceCard(withExample = false) {
  return `<section class="panel about">
    <div class="source-icon">${icon('sheet')}</div><div><h3>${e(L.sourceTitle)}</h3><p>${e(L.sourceCopy)}</p>${action(L.sourceLink, 'data', '', 'text-btn link-btn')}
      ${withExample ? action(L.snapshotExample, 'snapshot-example', '', 'text-btn link-btn archive-example') : ''}</div>
  </section>`;
}

function preview() {
  return `<section class="panel preview">
    <p class="eyebrow">${icon('chart')}${e(L.previewTag)}</p>
    <h2>${e(L.previewTitle)}</h2>
    <p class="preview-crop">${icon('pin')}${e(L.previewCrop)}</p>
    <div class="preview-chart" role="group" aria-label="${e(L.net)}">
      <div class="preview-line"><span>${e(L.yourOffer)}</span><strong>₹9,000</strong></div>
      <div class="bar local" aria-hidden="true"></div>
      <div class="preview-line"><span>${e(L.previewMarket)}</span><strong>₹11,100</strong></div>
      <div class="bar market" aria-hidden="true"></div>
    </div>
    <div class="preview-bottom"><strong>+₹2,100</strong><span>${e(L.previewDifference)}</span></div>
    <p class="preview-note">${e(L.previewNote)}</p>
    ${action(L.previewAction, 'sample-review', 'check', 'button outline sample-action')}
  </section>${sourceCard(true)}`;
}

function select(name, label, items, current, attrs = '') {
  return `<div class="select-wrap"><select name="${e(name)}" id="${e(name)}" aria-label="${e(label)}" ${attrs}>${items.map(([value, title]) =>
    `<option value="${e(value)}" ${value === current ? 'selected' : ''}>${e(title)}</option>`).join('')}</select>${icon('down')}</div>`;
}

function input(name, value, invalid = false, description = '', extra = '') {
  return `<input type="text" inputmode="decimal" maxlength="24" name="${e(name)}" id="${e(name)}" value="${e(value)}" ${invalid ? 'aria-invalid="true"' : ''} ${description ? 'aria-describedby="' + e(description) + '"' : ''} ${extra}>`;
}

function errorText(id, text) {
  return `<p class="form-error" id="${e(id)}">${e(text)}</p>`;
}

function lotSelect(field, items, error) {
  const id = fieldId(field);
  const list = [['', L.choose], ...Object.entries(items).map(([key, value]) => [key, value[lang]])];
  return `<div class="field"><label for="${id}">${e(L[field])}</label>
    ${select(id, L[field], list, lot[field], error ? 'aria-invalid="true" aria-describedby="' + id + '-error"' : '')}
    ${error ? errorText(id + '-error', error) : ''}</div>`;
}

function unitField(field, current, currentUnit, error) {
  const isOffer = field.includes('offer');
  const label = isOffer ? L.offer : L.quantity;
  return `<div class="field"><label for="${field}">${e(label)}</label>
    <div class="paired ${isOffer ? 'cash' : ''}">
      ${isOffer ? '<span aria-hidden="true">₹</span>' : ''}
      ${input(field, current, Boolean(error), error ? field + '-error' : '')}
      ${select(field + '-unit', isOffer ? L.offerUnit : L.quantityUnit, units.map(unit => [unit, L.units[unit]]), currentUnit)}
    </div>
    ${error ? errorText(field + '-error', error) : ''}
  </div>`;
}

function confirm() {
  return `${steps()}
    <div class="section-head"><h2 id="stage-heading" tabindex="-1">${e(L.confirmTitle)}</h2><p>${e(L.confirmCopy)}</p></div>
    ${transcriptUsed ? `<p class="tip">${icon('check')}${e(L.confirmPrefill)}</p>` : ''}
    ${Object.values(errors).some(Boolean) ? `<p class="form-error form-summary" role="alert">${e(L.invalid)}</p>` : ''}
    <form id="confirm-form" novalidate>
      <div class="form-grid">
        ${lotSelect('crop', crops, errors.crop && L.requiredCrop)}
        ${lotSelect('region', regions, errors.region && L.requiredRegion)}
        ${unitField('lot-quantity', lot.quantity, lot.quantityUnit, errors.quantity && L.requiredQuantity)}
        ${unitField('lot-offer', lot.offer, lot.offerUnit, errors.offer && L.requiredOffer)}
        <div class="field wide">
          <label for="lot-localCosts">${e(L.localCosts)}</label>
          ${input('lot-localCosts', lot.localCosts, errors.localCosts, 'cost-hint' + (errors.localCosts ? ' local-cost-error' : ''))}
          <p class="field-hint" id="cost-hint">${e(L.localCostHint)}</p>
          ${errors.localCosts ? errorText('local-cost-error', L.requiredCosts) : ''}
        </div>
      </div>
      <div class="primary-actions"><button class="button solid" type="submit">${icon('chart')}<span>${e(L.compare)}</span></button>
        ${action(L.back, 'back', '', 'button outline')}</div>
    </form>`;
}

function reviewSide() {
  return `<section class="panel preview review-side"><div class="source-icon">${icon('check')}</div><h2>${e(L.sideReviewTitle)}</h2><p>${e(L.sideReviewCopy)}</p>
    ${transcriptUsed ? `<blockquote dir="auto">${e(transcript)}</blockquote>` : ''}</section>${sourceCard()}`;
}

function resultSide() {
  const current = offerDraft || { value: lot.offer, unit: lot.offerUnit };
  const local = calculateLocal(lot);
  return `<section class="panel baseline">
    <p class="eyebrow">${icon('pin')}${e(L.yourOffer)}</p>
    <p class="baseline-net">${e(money(local.net))}</p>
    <p class="baseline-caption">${e(L.sellTotal)} · ${e(money(fixed(lot.offer, 2, 1000000)))} / ${e(L.units[lot.offerUnit])}</p>
    <div class="revise"><h2>${e(L.reviseTitle)}</h2><p>${e(L.reviseCopy)}</p>
      <form id="offer-form" novalidate>
        ${unitField('new-offer', current.value, current.unit, offerError && L.requiredOffer)}
        <button type="submit" class="button outline">${icon('edit')}<span>${e(L.updateOffer)}</span></button>
      </form>
    </div>
  </section>${sourceCard()}`;
}

function groups() { return groupRows(dataset?.rows || []); }

function variety(group) { return group.variety === 'Local' ? L.localVariety : group.variety; }
function marketName(row) { return lang === 'te' && row.marketTe ? row.marketTe : row.market; }

function costsFor(row) {
  return costs.get(row.id) || { transport: row.transport, selling: row.selling };
}

function resultRows(group) {
  if (!group) return [];
  const local = calculateLocal(lot);
  return group.rows.map(row => {
    const values = costsFor(row);
    return { row, ...estimateMarket(row, local.grams, values.transport, values.selling, local.net) };
  });
}

function marketCard(result, index) {
  const { row, gross, net, difference, travelCost, sellingCost } = result;
  const draft = costDrafts.get(row.id) || costsFor(row);
  const id = 'market-' + index;
  return `<article class="market-card" aria-labelledby="${id}">
    <div class="market-top"><div><h3 id="${id}">${e(marketName(row))}</h3>
      ${row.district ? `<p class="market-district">${e(row.district)}, ${e(row.state)}</p>` : ''}
      <p class="rate"><span>${e(L.reportedPrice)}</span> <strong>${e(money(row.paisePerQuintal))} / ${e(L.units.q)}</strong></p>
    </div><div class="market-estimate">
      <span>${e(L.net)}</span>
      ${net === null ? `<p class="net-missing">${e(L.netMissing)}</p>` :
        `<strong>${e(money(net))}</strong><p class="difference ${difference < 0 ? 'lower' : ''}">${difference ? e(money(Math.abs(difference))) + ' ' + e(difference > 0 ? L.more : L.less) : e(L.same)}</p>`}
    </div></div>
    <details class="cost-details" data-row="${index}" ${openCosts.has(row.id) || net === null ? 'open' : ''}>
      <summary><span>${e(L.breakdown)}</span><span class="summary-tail">${net === null ? '' : e(money(travelCost + sellingCost))} ${icon('down')}</span></summary>
      <p class="gross"><span>${e(L.gross)}</span><strong>${e(money(gross))}</strong></p>
      <p class="field-hint">${e(dataset.kind === 'demo' ? L.demoCosts : L.costHelp)}</p>
      <form class="cost-form" novalidate data-row="${index}">
        <div class="cost-fields">
          <div class="field"><label for="${id}-transport">${e(L.transport)}</label>${input(id + '-transport', draft.transport, false, '', 'required pattern="[0-9౦-౯०-९,.\\u202f]{1,24}"')}</div>
          <div class="field"><label for="${id}-selling">${e(L.selling)}</label>${input(id + '-selling', draft.selling, false, '', 'required pattern="[0-9౦-౯०-९,.\\u202f]{1,24}"')}</div>
        </div>
        <p class="form-error cost-error" id="${id}-cost-error" role="alert" hidden></p>
        <button type="submit" class="button outline">${e(L.updateCosts)}</button>
      </form>
    </details>
  </article>`;
}

function dataInfo() {
  if (dataset.kind === 'demo') {
    return {
      title: L.demoTitle,
      copy: dataset.reason === 'unavailable' ? L.feedFailed : dataset.reason === 'snapshot-missing' ? L.noSnapshot : L.demoBody,
    };
  }
  if (dataset.kind === 'snapshot') {
    return { title: L.archiveTitle, copy: dataset.reason === 'unavailable' ? L.archiveFallback : L.archiveCopy };
  }
  return { title: L.officialTitle, copy: L.resultCopy };
}

function results() {
  const list = groups();
  const group = list.find(item => item.key === selectedGroup);
  const info = dataset && dataInfo();
  const local = calculateLocal(lot);
  return `${steps()}
    <div class="section-head results-head"><h2 id="stage-heading" tabindex="-1">${e(L.results)}</h2>
      <p>${e(crops[lot.crop][lang])} · ${e(regions[lot.region][lang])} · ${e(number(local.grams / 1000))} ${e(L.units.kg)}</p>
      <div class="result-actions">${action(L.edit, 'edit', 'edit')}${action(L.newSale, 'new', '', 'text-btn link-btn')}</div></div>
    <div class="mobile-baseline"><div><p>${e(L.sellTotal)}</p><strong>${e(money(local.net))}</strong></div>${action(L.reviseTitle, 'go-to-offer', 'edit', 'text-btn')}</div>
    ${!dataset ? `<div class="result-notice" role="status">${e(L.loading)}</div>` : `
      <div class="result-notice ${dataset.kind !== 'official' ? 'demo-notice' : ''}">${icon('sheet')}<div>
        <strong>${e(info.title)}</strong>
        <p>${e(info.copy)}</p>
        ${dataset.kind === 'snapshot' ? `<p>${e(L.reportedOn)} · <time datetime="${e(dataset.rows[0].date)}">${e(dateLabel(dataset.rows[0].date))}</time></p>` : ''}
        ${priceSource === 'demo' ? action(L.switchGovernment, 'use-government', '', 'text-btn link-btn') :
          dataset.kind !== 'demo' ? action(L.switchDemo, 'use-demo', '', 'text-btn link-btn') : ''}
        ${dataset.reason === 'unavailable' && govConfigured ? action(L.retry, 'retry', '', 'text-btn link-btn') : ''}
        </div></div>
      ${list.length ? `<div class="results-filter">
        <div class="field"><label for="variety-group">${e(L.group)}</label>
          ${select('variety-group', L.group, (dataset.kind === 'demo' ? [] : [['', L.choose]]).concat(list.map(item => [item.key, variety(item) + ' / ' + item.grade + ' · ' + dateLabel(item.date)])), selectedGroup)}
          ${dataset.kind !== 'demo' ? `<p class="field-hint">${e(L.skipGroup)}</p>` : ''}</div>
        ${group ? action(speaking ? L.listening : L.listen, 'listen', speaking ? 'stop' : 'sound', 'button outline', 'id="listen-button"') : ''}</div>
        <p id="voice-message" class="field-hint" aria-live="polite" ${voiceMessage ? '' : 'hidden'}>${e(voiceMessage)}</p>
        ${group ? `<div class="market-head"><h3>${e(L.matches)} <span>${group.rows.length}</span></h3><p>${e(dataset.kind === 'demo' ? L.demoReport : L.reportedOn)} · <time datetime="${e(group.date)}">${e(dateLabel(group.date))}</time></p></div>
          ${group.rows.length === 1 ? `<p class="field-hint partial">${e(L.partial)}</p>` : ''}
          <div class="market-list">${resultRows(group).map(marketCard).join('')}</div>
          ${dataset.kind === 'demo' ? `<p class="result-caution">${e(L.resultCopy)}</p>` : ''}` :
          `<div class="empty-state"><h3>${e(L.chooseGroupTitle)}</h3></div>`}`
        : `<div class="empty-state"><h3>${e(L.noDataTitle)}</h3><p>${e(L.noData)}</p></div>`}
    `}`;
}

function announce(message) {
  const live = by('announcement');
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = message; });
}

function drawStage(focus = false) {
  by('primary').setAttribute('aria-label', L.navCompare);
  by('side').setAttribute('aria-label', L.sourceTitle);
  by('primary').innerHTML = [dictation, confirm, results][step]();
  by('side').innerHTML = [preview, reviewSide, resultSide][step]();
  if (focus) {
    by('stage-heading').focus({ preventScroll: true });
    by('workspace').scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

function draw() {
  document.documentElement.lang = lang;
  document.title = L.app + ' · ' + L.navCompare;
  document.querySelector('.skip').textContent = L.skip;
  header();
  hero();
  drawStage();
  footer();
}

function setLang(next) {
  if (lang === next) return;
  stopVoice();
  voiceMessage = '';
  lang = next;
  L = strings[lang];
  try { localStorage.setItem('awaaz-language', next); } catch { /* Storage is optional. */ }
  draw();
  document.querySelector('[data-action="' + next + '"]').focus({ preventScroll: true });
}

function showDialog(type) {
  const data = type === 'data';
  const title = data ? L.dataDialogTitle : L.flowDialogTitle;
  const link = data ? officialSource : 'https://docs.wisprflow.ai/articles/3152211871-setup-guide';
  const blocks = data ? [L.dataDialog1, L.dataDialog2, L.dataDialog3] : [L.flowInstall, L.flowDesktop, L.flowMobile];
  by('dialog').setAttribute('aria-labelledby', 'dialog-title');
  by('dialog').innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${e(title)}</h2>
    <button type="button" class="icon-button" data-action="close" aria-label="${e(L.close)}" autofocus>${icon('close')}</button></div>
    ${blocks.map(text => `<p>${e(text)}</p>`).join('')}
    <a class="dialog-link" href="${link}" target="_blank" rel="noopener noreferrer">${e(data ? L.officialCatalog : L.flowHelp)}</a>
    ${data ? `<a class="dialog-link" href="${snapshotURL}" target="_blank" rel="noopener noreferrer">${e(L.rawExport)}</a>` : ''}`;
  by('dialog').showModal();
}

function fresh() {
  fetchVersion++;
  stopVoice();
  voiceMessage = '';
  step = 0;
  lot = parseTranscript('');
  transcript = '';
  transcriptUsed = false;
  editing = false;
  dataset = null;
  selectedGroup = '';
  errors = {};
  offerError = false;
  offerDraft = null;
  costs.clear();
  costDrafts.clear();
  openCosts.clear();
  lastScope = '';
  priceSource = 'government';
  header();
  drawStage(true);
}

function beginReview(fromTranscript) {
  errors = {};
  if (fromTranscript) {
    transcriptUsed = true;
    lot = parseTranscript(transcript);
  } else if (!editing) {
    transcriptUsed = false;
    priceSource = 'government';
    lot = parseTranscript('');
  }
  step = 1;
  drawStage(true);
}

function fillSample(move) {
  transcript = sample[lang];
  priceSource = 'demo';
  if (move) return beginReview(true);
  by('transcript').value = transcript;
  by('review-button').disabled = false;
  by('transcript').focus();
}

let lastScope = '';
async function loadPrices(focus = false) {
  const version = ++fetchVersion;
  const { crop, region } = lot;
  const scope = [crop, region, calculateLocal(lot).grams].join('/');
  const sameScope = scope === lastScope;
  if (!sameScope) {
    costs.clear();
    costDrafts.clear();
    openCosts.clear();
  }
  lastScope = scope;
  stopVoice();
  voiceMessage = '';
  const previousGroup = sameScope ? selectedGroup : '';
  const previousKind = dataset?.kind;
  dataset = null;
  selectedGroup = '';
  drawStage(focus);
  let responseData;
  try {
    const query = new URLSearchParams({ crop, region, source: priceSource });
    const response = await fetch('/api/prices?' + query);
    if (!response.ok) throw new Error('Price API unavailable');
    responseData = await response.json();
    if (!['demo', 'official', 'snapshot'].includes(responseData.kind) || !Array.isArray(responseData.rows)) throw new Error('Invalid price response');
  } catch {
    responseData = { ...demoData(region, crop), reason: 'unavailable' };
  }
  if (version !== fetchVersion || step !== 2) return;
  dataset = responseData;
  const list = groups();
  if (previousKind && previousKind !== dataset.kind) {
    costs.clear();
    costDrafts.clear();
    openCosts.clear();
  }
  if (dataset.kind === 'demo') selectedGroup = list[0]?.key || '';
  else if (previousKind === dataset.kind && list.some(group => group.key === previousGroup)) selectedGroup = previousGroup;
  const active = document.activeElement;
  const activeId = active.id;
  const activeForm = active.form?.id;
  const headerAction = by('header').contains(active) ? active.dataset.action : '';
  header();
  drawStage();
  const focusTarget = (activeId && by(activeId)) ||
    (activeForm && by(activeForm)?.querySelector('button[type="submit"]')) ||
    (headerAction && by('header').querySelector('[data-action="' + headerAction + '"]'));
  focusTarget?.focus?.({ preventScroll: true });
  announce(dataInfo().title);
}

function voiceButton() {
  const button = by('listen-button');
  if (button) button.innerHTML = icon(speaking ? 'stop' : 'sound') + '<span>' + e(speaking ? L.listening : L.listen) + '</span>';
  const output = by('voice-message');
  if (output) {
    output.hidden = !voiceMessage;
    output.textContent = voiceMessage;
  }
}

function stopVoice() {
  if (!speaking) return;
  speaking = null;
  window.speechSynthesis?.cancel();
  voiceButton();
}

function readResults() {
  if (speaking) return stopVoice();
  const group = groups().find(item => item.key === selectedGroup);
  if (!group) return;
  const synth = window.speechSynthesis;
  const languageCode = lang === 'te' ? 'te' : 'en';
  const voices = synth?.getVoices().filter(voice => voice.lang.toLowerCase().split(/[-_]/u)[0] === languageCode);
  const voice = voices?.find(item => item.lang.toLowerCase().replace('_', '-') === languageCode + '-in') || voices?.[0];
  voiceMessage = '';
  if (!voice || typeof window.SpeechSynthesisUtterance !== 'function') {
    voiceMessage = L.voiceUnavailable;
    return voiceButton();
  }
  const speakMoney = amount => number(amount / 100) + ' ' + L.ttsRupees;
  const lines = [
    dataset.kind === 'demo' ? L.ttsDemo : dataInfo().title + '. ' + L.reportedOn + ' ' + dateLabel(group.date) + '.',
    L.ttsIntro + ' ' + speakMoney(calculateLocal(lot).net) + '.',
    ...resultRows(group).map(({ row, net, difference }) => marketName(row) + ', ' + (net === null ? L.ttsMissing :
      L.ttsMarket + ' ' + speakMoney(net) + '. ' +
      (difference === 0 ? L.same : speakMoney(Math.abs(difference)) + ' ' + (difference > 0 ? L.more : L.less)) + '.')),
    L.ttsCaution,
  ];
  const utterance = new SpeechSynthesisUtterance(lines.join(' '));
  utterance.lang = voice.lang;
  utterance.voice = voice;
  utterance.rate = 0.9;
  const finish = error => {
    if (speaking !== utterance) return;
    speaking = null;
    voiceMessage = error ? L.voiceError : '';
    voiceButton();
  };
  utterance.onend = () => finish(false);
  utterance.onerror = () => finish(true);
  speaking = utterance;
  voiceButton();
  try { synth.speak(utterance); } catch { finish(true); }
}

function rowForForm(form) {
  return groups().find(item => item.key === selectedGroup)?.rows[Number(form.dataset.row)];
}

function applyCosts(form) {
  const row = rowForForm(form);
  if (!row) return;
  const values = costDrafts.get(row.id) || costsFor(row);
  const bad = Object.entries(values).filter(([, value]) => fixed(value, 2, 100000000) === null);
  const error = form.querySelector('.cost-error');
  for (const field of form.querySelectorAll('input')) {
    const invalid = bad.some(([name]) => field.name.endsWith('-' + name));
    field.toggleAttribute('aria-invalid', invalid);
    if (invalid) field.setAttribute('aria-invalid', 'true');
    if (invalid) field.setAttribute('aria-describedby', error.id);
    else field.removeAttribute('aria-describedby');
  }
  if (bad.length) {
    error.textContent = L.requiredCosts;
    error.hidden = false;
    form.querySelector('[aria-invalid="true"]').focus();
    return;
  }
  stopVoice();
  voiceMessage = '';
  costs.set(row.id, values);
  openCosts.add(row.id);
  drawStage();
  document.querySelector('.cost-form[data-row="' + form.dataset.row + '"] button').focus({ preventScroll: true });
  announce(L.costUpdated);
}

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'transcript') {
    transcript = target.value;
    if (transcript !== sample.en && transcript !== sample.te) priceSource = 'government';
    by('review-button').disabled = !transcript.trim();
  } else if (target.form?.id === 'confirm-form') {
    const fields = { 'lot-crop': 'crop', 'lot-region': 'region', 'lot-quantity': 'quantity', 'lot-quantity-unit': 'quantityUnit', 'lot-offer': 'offer', 'lot-offer-unit': 'offerUnit', 'lot-localCosts': 'localCosts' };
    if (fields[target.id]) lot[fields[target.id]] = target.value;
  } else if (target.form?.id === 'offer-form') {
    offerDraft = { value: by('new-offer').value, unit: by('new-offer-unit').value };
  } else if (target.form?.classList.contains('cost-form')) {
    const row = rowForForm(target.form);
    if (row) {
      const fields = target.form.querySelectorAll('input');
      costDrafts.set(row.id, { transport: fields[0].value, selling: fields[1].value });
    }
  }
});

document.addEventListener('change', event => {
  if (event.target.id !== 'variety-group') return;
  stopVoice();
  voiceMessage = '';
  selectedGroup = event.target.value;
  drawStage();
  by('variety-group').focus({ preventScroll: true });
});

document.addEventListener('toggle', event => {
  if (!event.target.matches?.('details[data-row]') || !event.target.isConnected) return;
  const row = rowForForm(event.target);
  if (!row) return;
  if (event.target.open) openCosts.add(row.id);
  else openCosts.delete(row.id);
}, true);

document.addEventListener('submit', event => {
  const form = event.target;
  event.preventDefault();
  if (form.id === 'confirm-form') {
    errors = validateLot(lot);
    if (Object.values(errors).some(Boolean)) {
      drawStage();
      by('primary').querySelector('[aria-invalid="true"]').focus();
      return;
    }
    errors = {};
    step = 2;
    offerDraft = null;
    offerError = false;
    loadPrices(true);
  } else if (form.id === 'offer-form') {
    const next = { ...lot, offer: by('new-offer').value, offerUnit: by('new-offer-unit').value };
    offerError = validateLot(next).offer;
    if (!offerError) {
      stopVoice();
      voiceMessage = '';
      lot = next;
      offerDraft = null;
      announce(L.offerUpdated);
    }
    drawStage();
    (offerError ? by('new-offer') : by('offer-form').querySelector('button')).focus({ preventScroll: true });
  } else if (form.classList.contains('cost-form')) applyCosts(form);
});

document.addEventListener('click', event => {
  const link = event.target.closest('[data-action]');
  if (!link) return;
  switch (link.dataset.action) {
    case 'en': case 'te': return setLang(link.dataset.action);
    case 'data': case 'flow': return showDialog(link.dataset.action);
    case 'close': return by('dialog').close();
    case 'top': event.preventDefault(); return window.scrollTo({ top: 0 });
    case 'focus': return by('transcript').focus();
    case 'sample': return fillSample(false);
    case 'sample-review': return fillSample(true);
    case 'snapshot-example':
      transcript = snapshotExample[lang];
      priceSource = 'archive';
      return beginReview(true);
    case 'use-government': case 'use-demo':
      priceSource = link.dataset.action === 'use-demo' ? 'demo' : 'government';
      return loadPrices(true);
    case 'manual': return beginReview(false);
    case 'review': return beginReview(true);
    case 'back': step = 0; return drawStage(true);
    case 'new': return fresh();
    case 'retry': return loadPrices(true);
    case 'listen': return readResults();
    case 'go-to-offer': return by('new-offer').focus();
    case 'edit':
      fetchVersion++;
      stopVoice();
      editing = true;
      step = 1;
      return drawStage(true);
  }
});

draw();
fetch('/api/status').then(response => response.ok ? response.json() : null).then(status => {
  if (status?.governmentFeedConfigured) {
    govConfigured = true;
    if (!by('header').contains(document.activeElement)) header();
  }
}).catch(() => { /* The labeled demo remains usable. */ });
