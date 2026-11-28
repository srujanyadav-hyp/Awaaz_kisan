import { crops, regions, sample, snapshotURL, officialSource, parseTranscript, applyTranscript, validateLot, calculateLocal, estimateMarket, fixed, groupRows, units } from './domain.mjs';
import { strings } from './strings.mjs';

const by = id => document.getElementById(id);
const e = value => String(value ?? '').replace(/[&<>"']/gu, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const paths = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/>',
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
  crop: '<path d="M12 21V10m0 5C6 15 4 11 4 7c5 0 8 3 8 8Zm0-2c0-6 4-9 8-9 0 5-3 9-8 9Z"/>',
  trader: '<circle cx="12" cy="7" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
  mandi: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6"/>',
  truck: '<path d="M2 5h12v12H2zM14 9h4l4 4v4h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  scale: '<path d="M12 3v18m-5 0h10M4 7h16M5 7l-3 7h6L5 7zm14 0-3 7h6l-3-7z"/>',
};
const icon = name => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const action = (text, name, symbol = '', cls = 'text-btn', more = '') =>
  `<button class="${cls}" type="button" data-action="${name}" ${more}>${symbol ? icon(symbol) : ''}<span>${e(text)}</span></button>`;

const saleFields = ['crop', 'region', 'quantity', 'offer'];
const errorsFor = {
  crop: 'requiredCrop', region: 'requiredRegion', quantity: 'requiredQuantity', offer: 'requiredOffer', localCosts: 'requiredCosts',
};
let savedLanguage;
try { savedLanguage = localStorage.getItem('awaaz-language'); } catch { /* Storage is optional. */ }
let lang = savedLanguage === 'te' ? 'te' : 'en';
let L = strings[lang];
let step = 0;
let composerOpen = false;
let transcript = '';
let parsed = parseTranscript('');
let lot = { ...parsed };
let detail = '';
let errors = {};
let priceSource = 'government';
let dataset = null;
let selectedGroup = '';
let selectedMarket = '';
let fetchVersion = 0;
let lastScope = '';
let costEditor = false;
let costError = false;
let offerEditor = false;
let offerError = false;
let offerDraft = null;
let speaking = null;
let voiceMessage = '';
const costs = new Map();
const costDrafts = new Map();
const format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
const moneyFormats = [0, 2].map(digits => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: digits,
}));
const money = value => moneyFormats[value % 100 === 0 ? 0 : 1].format(value / 100);
const dateLabel = date => new Intl.DateTimeFormat(lang === 'te' ? 'te-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
const cropImage = crop => `<img class="crop-picture" src="/assets/crop-${crop}.webp" width="52" height="52" alt="">`;
const rupee = '<span class="rupee-symbol" aria-hidden="true">₹</span>';

function header() {
  by('header').innerHTML = `<div class="shell nav">
    <a class="brand" href="#top" aria-label="${e(L.app)}" data-action="top"><img src="/assets/mark.svg" width="44" height="44" alt=""><span><strong>${e(L.app)}</strong><small lang="${lang === 'en' ? 'te' : 'en'}">${e(L.appLocal)}</small></span></a>
    <div class="nav-actions">
      ${action(L.dataShort, 'data', 'sheet', 'text-btn data-short')}
      <div class="language" role="group" aria-label="${e(L.lang)}">
        <button type="button" lang="en" data-action="en" aria-pressed="${lang === 'en'}">EN</button>
        <button type="button" lang="te" data-action="te" aria-pressed="${lang === 'te'}">తెలుగు</button>
      </div>
    </div>
  </div>`;
}

function steps() {
  const symbols = ['mic', 'check', 'scale'];
  return `<ol class="steps">${L.steps.map((label, index) =>
    `<li class="${index < step ? 'done' : ''}" ${index === step ? 'aria-current="step"' : ''}><span class="step-icon">${icon(symbols[index])}</span><span>${e(label)}</span></li>`).join('')}</ol>`;
}

function dictation() {
  return `${steps()}
    <div class="service-intro">
      <div><h1 id="stage-heading" tabindex="-1">${e(L.heroLead)} <span>${e(L.heroTail)}</span></h1><p>${e(L.heroBody)}</p></div>
      <img class="phone-art" src="/assets/farmers-harvest.webp" width="900" height="675" alt="${e(L.harvestAlt)}">
    </div>
    <div class="entry-actions">
      ${action(L.speak, 'speak', 'mic', 'button solid speak', 'aria-controls="composer" aria-expanded="' + composerOpen + '"')}
      ${action(L.manual, 'manual', 'crop', 'button outline')}
    </div>
    <div class="dictation-box" id="composer" ${composerOpen ? '' : 'hidden'}>
      <label for="transcript">${e(L.transcript)}</label>
      <p id="flow-hint" class="field-hint">${e(L.flowHint)}</p>
      <textarea id="transcript" rows="3" maxlength="1200" aria-describedby="flow-hint sale-prompts" placeholder="${e(L.transcriptHint)}" dir="auto">${e(transcript)}</textarea>
      <ul id="sale-prompts" class="sale-prompts">${[['crop', L.crop], ['pin', L.region], ['scale', L.quantity], ['rupee', L.offer]].map(([symbol, label]) => `<li>${symbol === 'rupee' ? rupee : icon(symbol)}${e(label)}</li>`).join('')}</ul>
      <div class="primary-actions">
        ${action(L.review, 'review', 'check', 'button solid', 'id="review-button"' + (transcript.trim() ? '' : ' disabled'))}
        ${action(L.how, 'flow', 'help')}
      </div>
    </div>
    <div class="example-actions">${action(L.example, 'example', '', 'text-btn link-btn')}</div>`;
}

function select(name, label, items, current) {
  return `<div class="select-wrap"><select name="${e(name)}" id="${e(name)}" aria-label="${e(label)}">${items.map(([value, title]) =>
    `<option value="${e(value)}" ${value === current ? 'selected' : ''}>${e(title)}</option>`).join('')}</select>${icon('down')}</div>`;
}

function input(name, value, invalid = false, description = '') {
  return `<input type="text" inputmode="decimal" maxlength="24" name="${e(name)}" id="${e(name)}" value="${e(value)}" ${invalid ? 'aria-invalid="true"' : ''} ${description ? 'aria-describedby="' + e(description) + '"' : ''}>`;
}

function errorText(id, text) {
  return `<p class="form-error" id="${e(id)}" role="alert">${e(text)}</p>`;
}

function unitField(field, label, current, unit, isOffer, error) {
  return `<div class="field"><label for="${field}">${e(label)}</label>
      <div class="paired ${isOffer ? 'cash' : ''}">
        ${isOffer ? rupee : ''}
        ${input(field, current, Boolean(error), error ? field + '-error' : '')}
        ${select(field + '-unit', isOffer ? L.offerUnit : L.quantityUnit, units.map(key => [key, L.units[key]]), unit)}
      </div>
      ${error ? errorText(field + '-error', error) : ''}
    </div>`;
}

function editTile(field, value, hint, symbol) {
  return `<button class="sale-tile ${errors[field] ? 'invalid-tile' : ''}" type="button" id="tile-${field}" data-action="tile" data-field="${field}"
    aria-expanded="${detail === field}" aria-controls="tile-editor">
    <span class="tile-icon">${symbol}</span><span class="tile-text"><span>${e(L[field])}</span><strong>${e(value || hint)}</strong></span>${icon('edit')}</button>`;
}

function detailEditor() {
  const field = detail;
  const error = errors[field] && L[errorsFor[field]];
  if (!field) return '<div id="tile-editor" hidden></div>';
  if (field === 'crop' || field === 'region') {
    const isCrop = field === 'crop';
    return `<div id="tile-editor" class="editor"><h2 id="editor-title">${e(isCrop ? L.chooseCrop : L.chooseRegion)}</h2>
      <div class="choice-grid" role="group" aria-labelledby="editor-title">${Object.entries(isCrop ? crops : regions).map(([key, value]) =>
        `<button type="button" class="choice" data-action="pick" data-value="${key}" aria-pressed="${lot[field] === key}">
          ${isCrop ? cropImage(key) : icon('pin')}<span>${e(value[lang])}</span></button>`).join('')}</div>
      ${error ? errorText('editor-error', error) : ''}</div>`;
  }
  return `<div class="editor" id="tile-editor">
    ${field === 'localCosts'
      ? `<div class="field"><label for="detail-localCosts">${e(L.localCosts)} (₹)</label>
          ${input('detail-localCosts', lot.localCosts, Boolean(error), error ? 'localCosts-error' : '')}
          ${error ? errorText('localCosts-error', error) : ''}</div>`
      : unitField('detail-' + field, L[field], lot[field], lot[field + 'Unit'], field === 'offer', error)}
    <button type="submit" value="detail" class="button outline">${icon('check')}${e(L.save)}</button>
  </div>`;
}

function confirm() {
  const crop = crops[lot.crop];
  const cost = fixed(lot.localCosts, 2, 100000000);
  return `${steps()}
    <div class="section-head confirm-head">
      <div><h1 id="stage-heading" tabindex="-1">${e(L.confirmTitle)}</h1><p>${e(L.confirmHint)}</p>
        ${priceSource === 'demo' ? `<span class="source-note demo-note">${e(L.exampleSale)}</span>` : ''}</div>
      <img class="phone-check" src="/assets/sale-checklist.webp" width="520" height="520" alt="">
    </div>
    <form id="confirm-form" novalidate>
      <div class="tile-grid">
        ${editTile('crop', crop?.[lang], L.chooseCrop, crop ? cropImage(lot.crop) : icon('crop'))}
        ${editTile('region', regions[lot.region]?.[lang], L.chooseRegion, icon('pin'))}
        ${editTile('quantity', lot.quantity && lot.quantity + ' ' + L.units[lot.quantityUnit], L.addWeight, icon('scale'))}
        ${editTile('offer', lot.offer && '₹' + lot.offer + ' / ' + L.units[lot.offerUnit], L.addOffer, rupee)}
      </div>
      ${detail === 'localCosts' ? '' : detailEditor()}
      ${action(L.localCosts + (cost === null ? '' : ' · ' + money(cost)), 'tile', 'edit', 'text-btn local-costs',
        'id="tile-localCosts" data-field="localCosts" aria-controls="tile-editor" aria-expanded="' + (detail === 'localCosts') + '"')}
      ${detail === 'localCosts' ? detailEditor() : ''}
      ${Object.values(errors).some(Boolean) ? errorText('confirm-error', L.invalid) : ''}
      <div class="primary-actions">
        <button class="button solid" type="submit" value="compare">${icon('scale')}<span>${e(L.compare)}</span></button>
        ${action(L.back, 'back', '', 'button outline')}
      </div>
    </form>`;
}

function sideArt() {
  return step === 0
    ? `<div class="market-art"><img src="/assets/farmers-harvest.webp" width="900" height="675" alt="${e(L.harvestAlt)}" fetchpriority="high"></div>`
    : '<div class="review-side"><img src="/assets/sale-checklist.webp" width="520" height="520" alt=""></div>';
}

function groups() { return groupRows(dataset?.rows || []); }
function activeGroup() { return groups().find(group => group.key === selectedGroup); }
function activeMarket(group = activeGroup()) { return group?.rows.find(row => row.id === selectedMarket); }
function marketName(row) { return lang === 'te' && row.marketTe ? row.marketTe : row.market; }
function costsFor(row) { return costs.get(row.id) || { transport: row.transport, selling: row.selling }; }
function estimate(row, local) {
  if (!row) return null;
  const values = costsFor(row);
  return estimateMarket(row, local.grams, values.transport, values.selling, local.net);
}

function sourceLabel() {
  if (!dataset || dataset.kind === 'unavailable') return '';
  return L[{ demo: 'demoTitle', snapshot: 'archiveTitle', official: 'officialTitle' }[dataset.kind]];
}

function costForm(row) {
  const draft = costDrafts.get(row.id) || costsFor(row);
  const travelInvalid = costError && fixed(draft.transport, 2, 100000000) === null;
  const sellingInvalid = costError && fixed(draft.selling, 2, 100000000) === null;
  return `<form class="editor result-editor" id="cost-form" novalidate>
    <h2>${e(L.costs)}</h2>
    <div class="cost-fields">
      <div class="field"><label for="market-transport">${e(L.transport)}</label>${input('market-transport', draft.transport, travelInvalid, travelInvalid ? 'cost-error' : '')}</div>
      <div class="field"><label for="market-selling">${e(L.selling)}</label>${input('market-selling', draft.selling, sellingInvalid, sellingInvalid ? 'cost-error' : '')}</div>
    </div>
    <p class="field-hint">${e(L.costHelp)}</p>
    ${costError ? errorText('cost-error', L.requiredCosts) : ''}
    <button type="submit" class="button solid">${icon('check')}${e(L.save)}</button>
  </form>`;
}

function offerForm() {
  const draft = offerDraft || { value: lot.offer, unit: lot.offerUnit };
  return `<form id="offer-form" class="editor result-editor" novalidate>
    ${unitField('new-offer', L.offer, draft.value, draft.unit, true, offerError && L.requiredOffer)}
    <button type="submit" class="button solid">${icon('check')}${e(L.updateOffer)}</button>
  </form>`;
}

function marketPickers(list, group) {
  return `<div class="result-pickers">
    ${dataset.kind !== 'demo' ? `<div class="field"><label for="variety-group">${e(L.group)}</label>
      ${select('variety-group', L.group, [['', L.choose], ...list.map(item => [item.key,
        (item.variety === 'Local' ? L.localVariety : item.variety) + ' / ' + item.grade + ' · ' + dateLabel(item.date)])], selectedGroup)}
      ${group ? '' : `<p class="field-hint">${e(L.skipGroup)}</p>`}</div>` : ''}
    ${group ? `<div class="field"><label for="market-select">${e(L.mandi)}</label>
      ${select('market-select', L.mandi, [['', L.chooseMandi], ...group.rows.map(row => [row.id, marketName(row)])], selectedMarket)}</div>` : ''}
  </div>`;
}

function comparison(local, row, total) {
  return `<div class="price-pair ${row ? '' : 'local-only'}">
    <section class="price-box trader-price"><h2>${icon('trader')}${e(L.trader)}</h2><strong>${e(money(local.net))}</strong></section>
    ${row ? `<section class="price-box mandi-price" aria-label="${e(L.net)}">
      <h2>${icon('mandi')}${e(marketName(row))}</h2>
      ${total.net === null ? `<p>${e(L.pendingAmount)}</p>` : `<strong>${e(money(total.net))}</strong>`}
    </section>` : ''}
  </div>
  ${total?.difference != null ? `<p class="difference-banner ${total.difference < 0 ? 'difference-lower' : ''}">${total.difference ?
    `<strong>${e(money(Math.abs(total.difference)))}</strong> ${e(total.difference > 0 ? L.more : L.less)}` : e(L.same)}</p>` : ''}`;
}

function priceDetails(row, total) {
  return `<div class="reported-rate">
    <span>${e(dataset.kind === 'demo' ? L.exampleRate : L.reportedPrice)} <strong>${e(money(row.paisePerQuintal))} / ${e(L.units.q)}</strong></span>
    ${dataset.kind === 'official' ? `<span>${e(sourceLabel())} · <time datetime="${e(row.date)}">${e(dateLabel(row.date))}</time></span>` : ''}
  </div>
  <details class="price-details">
    <summary>${e(L.breakdown)}${icon('down')}</summary>
    <dl><div><dt>${e(L.gross)}</dt><dd>${e(money(total.gross))}</dd></div>
    ${total.net === null ? '' : `<div><dt>${e(L.costs)}</dt><dd>−${e(money(total.travelCost + total.sellingCost))}</dd></div>`}</dl>
    ${dataset.kind === 'demo' ? '' : `<p class="field-hint">${e(L.resultCopy)}</p>`}
  </details>`;
}

function results() {
  const list = groups();
  const group = activeGroup();
  const row = activeMarket(group);
  const local = calculateLocal(lot);
  const total = estimate(row, local);
  const source = sourceLabel();
  return `${steps()}
    <div class="section-head results-head"><h1 id="stage-heading" tabindex="-1">${e(L.results)}</h1>
      <p>${e(crops[lot.crop][lang])} · ${e(regions[lot.region][lang])} · ${e(lot.quantity)} ${e(L.units[lot.quantityUnit])}</p></div>
    ${!dataset ? `<p class="field-hint loading" role="status">${e(L.loading)}</p>` : ''}
    ${source && !row ? `<p class="source-note ${dataset.kind === 'official' ? '' : 'demo-note'}">${e(source)}
      ${dataset.kind === 'snapshot' ? `· <time datetime="${e(dataset.rows[0].date)}">${e(dateLabel(dataset.rows[0].date))}</time>` : ''}</p>` : ''}
    ${row && dataset.kind !== 'official' ? `<p class="source-note demo-note">${e(source)}
      ${dataset.kind === 'snapshot' ? `· <time datetime="${e(row.date)}">${e(dateLabel(row.date))}</time>` : ''}</p>` : ''}
    ${list.length ? marketPickers(list, group) : ''}
    ${comparison(local, row, total)}
    ${dataset?.kind === 'unavailable' ? `<div class="empty-state">${icon('sheet')}<div><h2>${e(L.noDataTitle)}</h2>
      <p>${e(dataset.reason === 'feed-unavailable' ? L.feedFailed : L.noData)}</p></div></div>` : ''}
    <div class="result-actions">
      ${dataset ? action(speaking ? L.listening : L.listen, 'listen', speaking ? 'stop' : 'sound', 'button outline', 'id="listen-button"') : ''}
      ${row ? action(total.net === null ? L.addCosts : L.editCosts, 'costs', 'truck', total.net === null ? 'button solid' : 'button outline',
        'id="cost-button" aria-expanded="' + costEditor + '" aria-controls="cost-section"') : ''}
      ${action(L.reviseTitle, 'offer', 'edit', 'button outline', 'id="offer-button" aria-expanded="' + offerEditor + '" aria-controls="offer-section"')}
    </div>
    <p id="voice-message" class="field-hint" aria-live="polite" ${voiceMessage ? '' : 'hidden'}>${e(voiceMessage)}</p>
    <div id="cost-section" ${row && costEditor ? '' : 'hidden'}>${row && costEditor ? costForm(row) : ''}</div>
    <div id="offer-section" ${offerEditor ? '' : 'hidden'}>${offerEditor ? offerForm() : ''}</div>
    ${row ? priceDetails(row, total) : ''}
    <div class="other-actions">
      ${action(L.edit, 'edit', 'edit')}${action(L.newSale, 'new')}
      ${dataset?.archiveAvailable ? action(L.archiveExample, 'archive', 'sheet') : ''}
      ${dataset?.kind === 'unavailable' ? action(L.switchDemo, 'demo') : ''}
      ${dataset?.reason === 'feed-unavailable' ? action(L.retry, 'retry') : ''}
      ${dataset && (dataset.kind === 'demo' || dataset.kind === 'snapshot') ? action(L.switchGovernment, 'government', 'sheet') : ''}
    </div>`;
}

function announce(message) {
  const live = by('announcement');
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = message; });
}

function drawStage(focus = false) {
  by('workspace').dataset.stage = ['entry', 'confirm', 'results'][step];
  by('primary').innerHTML = [dictation, confirm, results][step]();
  by('side').hidden = step === 2;
  by('side').setAttribute('aria-label', L.app);
  by('side').innerHTML = step === 2 ? '' : sideArt();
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
  drawStage();
  by('footer').innerHTML = `<span>${e(L.footer)}</span>${action(L.dataShort, 'data', 'sheet', 'text-btn footer-data')}`;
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
  const blocks = data ? [L.dataDialog1, L.dataDialog2, L.dataDialog3] : [L.flowMobile, L.flowDesktop];
  by('dialog').setAttribute('aria-labelledby', 'dialog-title');
  by('dialog').innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${e(title)}</h2>
    <button type="button" class="icon-button" data-action="close" aria-label="${e(L.close)}" autofocus>${icon('close')}</button></div>
    ${blocks.map(text => `<p>${e(text)}</p>`).join('')}
    <a class="dialog-link" href="${link}" target="_blank" rel="noopener noreferrer">${e(data ? L.officialCatalog : L.flowHelp)}</a>
    ${data ? `<a class="dialog-link" href="${snapshotURL}" target="_blank" rel="noopener noreferrer">${e(L.rawExport)}</a>` : ''}`;
  by('dialog').showModal();
}

function focusEditor() {
  const panel = by('tile-editor');
  (panel.querySelector('input') || panel.querySelector('[aria-pressed="true"]') || panel.querySelector('button'))?.focus();
}

function startConfirmation(field = '') {
  detail = field;
  errors = {};
  step = 1;
  drawStage(true);
  if (field) focusEditor();
}

function startExample() {
  transcript = sample[lang];
  parsed = parseTranscript(transcript);
  lot = { ...parsed };
  composerOpen = true;
  priceSource = 'demo';
  startConfirmation();
}

function reviewTranscript() {
  const next = parseTranscript(transcript);
  lot = applyTranscript(lot, parsed, next);
  parsed = next;
  startConfirmation();
}

function fresh() {
  fetchVersion++;
  stopVoice();
  step = 0;
  composerOpen = false;
  transcript = '';
  parsed = parseTranscript('');
  lot = { ...parsed };
  detail = '';
  errors = {};
  priceSource = 'government';
  dataset = null;
  selectedGroup = '';
  selectedMarket = '';
  lastScope = '';
  costEditor = false;
  offerEditor = false;
  costError = false;
  offerError = false;
  offerDraft = null;
  voiceMessage = '';
  costs.clear();
  costDrafts.clear();
  drawStage(true);
}

function finishDetail() {
  const field = detail;
  delete errors[field];
  detail = '';
  drawStage();
  by('tile-' + field).focus({ preventScroll: true });
}

function checkSale(submitter) {
  const invalid = validateLot(lot);
  if (submitter?.value === 'detail') {
    if (!invalid[detail]) return finishDetail();
    errors[detail] = true;
    drawStage();
    return focusEditor();
  }
  const first = [...saleFields, 'localCosts'].find(field => invalid[field]);
  if (first) {
    errors = { [first]: true };
    detail = first;
    drawStage();
    return focusEditor();
  }
  errors = {};
  detail = '';
  if (priceSource === 'archive' && !lastScope.startsWith(lot.crop + '/' + lot.region + '/')) priceSource = 'government';
  step = 2;
  loadPrices(true);
}

function chooseInitialMarket(group) {
  return group && (dataset.kind === 'demo' || group.rows.length === 1) ? group.rows[0].id : '';
}

async function loadPrices(focus = false) {
  const version = ++fetchVersion;
  const { crop, region } = lot;
  const scope = [crop, region, calculateLocal(lot).grams, priceSource].join('/');
  const sameScope = scope === lastScope;
  const previousGroup = sameScope ? selectedGroup : '';
  const previousMarket = sameScope ? selectedMarket : '';
  if (!sameScope) {
    costs.clear();
    costDrafts.clear();
  }
  lastScope = scope;
  stopVoice();
  voiceMessage = '';
  costEditor = false;
  offerEditor = false;
  costError = false;
  offerError = false;
  offerDraft = null;
  dataset = null;
  selectedGroup = '';
  selectedMarket = '';
  drawStage(focus);

  let responseData;
  try {
    const query = new URLSearchParams({ crop, region, source: priceSource });
    const response = await fetch('/api/prices?' + query);
    if (!response.ok) throw new Error('Price API unavailable');
    responseData = await response.json();
    const allowedKind = { demo: 'demo', government: 'official', archive: 'snapshot' }[priceSource];
    if (![allowedKind, 'unavailable'].includes(responseData.kind) || !Array.isArray(responseData.rows)) throw new Error('Invalid price response');
  } catch {
    responseData = { kind: 'unavailable', reason: 'feed-unavailable', rows: [] };
  }
  if (version !== fetchVersion || step !== 2) return;
  dataset = responseData;

  const list = groups();
  selectedGroup = list.some(group => group.key === previousGroup) ? previousGroup :
    dataset.kind === 'demo' ? list[0]?.key || '' : '';
  const group = activeGroup();
  selectedMarket = group?.rows.some(row => row.id === previousMarket) ? previousMarket : chooseInitialMarket(group);
  const activeId = document.activeElement.id;
  drawStage();
  if (activeId) by(activeId)?.focus({ preventScroll: true });
  announce(sourceLabel() || L.noDataTitle);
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

function speechLines() {
  if (dataset.kind === 'unavailable') return [L.noDataTitle, dataset.reason === 'feed-unavailable' ? L.feedFailed : L.noData];
  const local = calculateLocal(lot);
  const group = activeGroup();
  const row = activeMarket(group);
  const total = estimate(row, local);
  const speakMoney = amount => format.format(amount / 100) + ' ' + L.ttsRupees;
  const lines = [dataset.kind === 'demo' ? L.ttsDemo : sourceLabel(), L.ttsIntro + ' ' + speakMoney(local.net)];
  if (!group) return [...lines, L.skipGroup];
  if (!row) return [...lines, L.chooseMandi];
  if (dataset.kind !== 'demo') lines.push(dateLabel(row.date));
  if (total.net === null) return [...lines, marketName(row), L.ttsMissing];
  lines.push(marketName(row) + ', ' + L.ttsMarket + ' ' + speakMoney(total.net));
  lines.push(total.difference ? speakMoney(Math.abs(total.difference)) + ' ' + (total.difference > 0 ? L.more : L.less) : L.same);
  if (dataset.kind !== 'demo') lines.push(L.resultCopy);
  return lines;
}

function readResults() {
  if (speaking) return stopVoice();
  const synth = window.speechSynthesis;
  const languageCode = lang === 'te' ? 'te' : 'en';
  const voices = synth?.getVoices().filter(voice => voice.lang.toLowerCase().split(/[-_]/u)[0] === languageCode);
  const voice = voices?.find(item => item.lang.toLowerCase().replace('_', '-') === languageCode + '-in') || voices?.[0];
  voiceMessage = '';
  if (!voice || typeof window.SpeechSynthesisUtterance !== 'function') {
    voiceMessage = L.voiceUnavailable;
    return voiceButton();
  }
  const utterance = new SpeechSynthesisUtterance(speechLines().join('. '));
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

function saveCosts() {
  const row = activeMarket();
  if (!row) return;
  const values = { transport: by('market-transport').value, selling: by('market-selling').value };
  costDrafts.set(row.id, values);
  costError = Object.values(values).some(value => fixed(value, 2, 100000000) === null);
  if (costError) {
    drawStage();
    return by('cost-form').querySelector('[aria-invalid="true"]').focus();
  }
  stopVoice();
  voiceMessage = '';
  costs.set(row.id, values);
  costDrafts.delete(row.id);
  costEditor = false;
  drawStage();
  by('cost-button').focus({ preventScroll: true });
  announce(L.costUpdated);
}

function saveOffer() {
  const next = { ...lot, offer: by('new-offer').value, offerUnit: by('new-offer-unit').value };
  offerError = validateLot(next).offer;
  if (offerError) {
    offerDraft = { value: next.offer, unit: next.offerUnit };
    drawStage();
    return by('new-offer').focus();
  }
  stopVoice();
  voiceMessage = '';
  lot = next;
  offerDraft = null;
  offerEditor = false;
  drawStage();
  by('offer-button').focus({ preventScroll: true });
  announce(L.offerUpdated);
}

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'transcript') {
    transcript = target.value;
    if (transcript !== sample.en && transcript !== sample.te) priceSource = 'government';
    by('review-button').disabled = !transcript.trim();
  } else if (target.form?.id === 'confirm-form') {
    const fields = { 'detail-quantity': 'quantity', 'detail-quantity-unit': 'quantityUnit', 'detail-offer': 'offer', 'detail-offer-unit': 'offerUnit', 'detail-localCosts': 'localCosts' };
    if (fields[target.id]) lot[fields[target.id]] = target.value;
  } else if (target.form?.id === 'offer-form') {
    offerDraft = { value: by('new-offer').value, unit: by('new-offer-unit').value };
  } else if (target.form?.id === 'cost-form') {
    const row = activeMarket();
    if (row) costDrafts.set(row.id, { transport: by('market-transport').value, selling: by('market-selling').value });
  }
});

document.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id !== 'variety-group' && id !== 'market-select') return;
  stopVoice();
  voiceMessage = '';
  costEditor = false;
  costError = false;
  if (id === 'variety-group') {
    selectedGroup = value;
    selectedMarket = chooseInitialMarket(activeGroup());
  } else {
    selectedMarket = value;
  }
  drawStage();
  by(id).focus({ preventScroll: true });
});

document.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'confirm-form') checkSale(event.submitter);
  else if (event.target.id === 'cost-form') saveCosts();
  else if (event.target.id === 'offer-form') saveOffer();
});

document.addEventListener('click', event => {
  const link = event.target.closest('[data-action]');
  if (!link) return;
  switch (link.dataset.action) {
    case 'en': case 'te': return setLang(link.dataset.action);
    case 'data': case 'flow': return showDialog(link.dataset.action);
    case 'close': return by('dialog').close();
    case 'top': event.preventDefault(); return window.scrollTo({ top: 0 });
    case 'speak':
      composerOpen = true;
      by('composer').hidden = false;
      link.setAttribute('aria-expanded', 'true');
      return by('transcript').focus();
    case 'example': return startExample();
    case 'manual': return startConfirmation('crop');
    case 'review': return reviewTranscript();
    case 'tile': {
      const field = link.dataset.field;
      detail = field === detail ? '' : field;
      drawStage();
      return detail ? focusEditor() : by('tile-' + field).focus({ preventScroll: true });
    }
    case 'pick':
      lot[detail] = link.dataset.value;
      return finishDetail();
    case 'back':
      step = 0;
      return drawStage(true);
    case 'new': return fresh();
    case 'demo': case 'government': case 'archive':
      priceSource = link.dataset.action;
      return loadPrices(true);
    case 'retry': return loadPrices(true);
    case 'listen': return readResults();
    case 'costs':
      costEditor = !costEditor;
      if (costEditor) offerEditor = false;
      drawStage();
      return by(costEditor ? 'market-transport' : 'cost-button').focus();
    case 'offer':
      offerEditor = !offerEditor;
      if (offerEditor) costEditor = false;
      drawStage();
      return by(offerEditor ? 'new-offer' : 'offer-button').focus();
    case 'edit':
      fetchVersion++;
      stopVoice();
      return startConfirmation();
  }
});

draw();
