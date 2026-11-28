import { crops, regions, sample, snapshotURL, officialSource, parseTranscript, interpretTranscript, interpretUpdate, applyTranscript, validateLot, calculateLocal, estimateMarket, fixed, discoveryGroups, indiaDate, lotGrams, units } from './domain.mjs';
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
let extracted = new Set();
let confirmed = new Set();
let ambiguous = {};
let localCostGrams = null;
let localCostValue = '';
let updateVoice = false;
let voiceDraft = '';
let voicePending = null;
let voiceIssue = '';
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
const ratePerKg = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 4, minimumFractionDigits: 0 });
const kgRate = row => ratePerKg.format(row.paisePerQuintal / 10000);
const daysOld = date => (Date.parse(indiaDate()) - Date.parse(date)) / 86400000;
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
  const symbols = ['mic', 'check', 'mandi', 'scale'];
  const stage = step === 2 && selectedMarket ? 3 : step;
  const labels = [L.steps[0], L.steps[1], L.discover, L.compareStage];
  return `<ol class="steps">${labels.map((label, index) =>
    `<li class="${index < stage ? 'done' : ''}" ${index === stage ? 'aria-current="step"' : ''}><span class="step-icon">${icon(symbols[index])}</span><span>${e(label)}</span></li>`).join('')}</ol>`;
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
    <span class="tile-icon">${symbol}</span><span class="tile-text"><span>${e(L[field])}</span><strong>${e(value || hint)}</strong>${ambiguous[field] || (value && extracted.has(field)) || (value && confirmed.has(field)) ?
    `<small>${e(ambiguous[field] ? L[field === 'region' ? 'confirmPlace' : ambiguous[field]] : extracted.has(field) ? L.unconfirmed : L.confirmed)}</small>` : ''}</span>${icon('edit')}</button>`;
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
          ${localCostValue !== '' && localCostGrams !== lotGrams(lot) ? `<p class="field-hint">${e(L.reconfirm)}</p>` : ''}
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
      ${action(L.localCosts + (cost === null ? ' · ' + L.unknown : ' · ' + money(cost)), 'tile', 'edit', 'text-btn local-costs',
        'id="tile-localCosts" data-field="localCosts" aria-controls="tile-editor" aria-expanded="' + (detail === 'localCosts') + '"')}
      ${detail === 'localCosts' ? detailEditor() : ''}
      ${Object.values(errors).some(Boolean) ? errorText('confirm-error', L.invalid) : ''}
      <div class="primary-actions">
        <button class="button solid" type="submit" value="compare">${icon('scale')}<span>${e(L.discover)}</span></button>
        ${action(L.back, 'back', '', 'button outline')}
      </div>
    </form>
    ${voiceWorkspace()}`;
}

function sideArt() {
  return step === 0
    ? `<div class="market-art"><img src="/assets/farmers-harvest.webp" width="900" height="675" alt="${e(L.harvestAlt)}" fetchpriority="high"></div>`
    : '<div class="review-side"><img src="/assets/sale-checklist.webp" width="520" height="520" alt=""></div>';
}

function groups() { return discoveryGroups(dataset?.rows || []); }
function activeGroup() { return groups().find(group => group.key === selectedGroup); }
function activeMarket(group = activeGroup()) { return group?.rows.find(row => row.id === selectedMarket); }
function marketName(row) { return lang === 'te' && row.marketTe ? row.marketTe : row.market; }
function costsFor(row) { return costs.get(row.id) || { transport: '', selling: '', grams: null }; }
function localEstimate() {
  return calculateLocal({ ...lot, localCosts: localCostGrams === lotGrams(lot) ? localCostValue : '' });
}
function costsOutdated(row) {
  return costs.has(row.id) && costsFor(row).grams !== lotGrams(lot);
}
function estimate(row, local) {
  if (!row) return null;
  const values = costsFor(row);
  return estimateMarket(row, local.grams, costsOutdated(row) ? '' : values.transport, costsOutdated(row) ? '' : values.selling, local.net);
}

function sourceLabel() {
  if (!dataset || dataset.kind === 'unavailable') return '';
  return L[{ demo: 'demoTitle', snapshot: 'archiveTitle', official: 'officialTitle', cached: 'cachedTitle' }[dataset.kind]];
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
    <p class="field-hint">${e(costsOutdated(row) ? L.reconfirm : L.costHelp)}</p>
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

function availableClass(value, missing) {
  return value === 'Local' ? L.localVariety : value || missing;
}

function discovery(list, local) {
  return `<section class="market-discovery" aria-labelledby="stage-heading">
    <p class="field-hint">${e(L.scope)} · ${e(L.scopeText[lot.region])}</p>
    <p class="field-hint">${e(dataset.kind === 'demo' ? L.discoveryHelp : L.reportedModal + '. ' + L.discoveryHelp)}</p>
    ${list.map(group => `<section class="market-group" aria-label="${e(availableClass(group.variety, L.noVariety) + ' · ' + availableClass(group.grade, L.noGrade))}">
      <h3>${e(availableClass(group.variety, L.noVariety))} · ${e(availableClass(group.grade, L.noGrade))}</h3>
      <ul class="market-rows">${[...group.rows].sort((a, b) => group.variety && group.grade ? b.paisePerQuintal - a.paisePerQuintal : marketName(a).localeCompare(marketName(b))).map(row => {
        const gross = estimate(row, local).gross;
        const place = row.district || row.state;
        return `<li><div class="market-row">
          <div><h4>${icon('mandi')}${e(marketName(row))}</h4>
            <p>${e([place, crops[lot.crop][lang]].filter(Boolean).join(' · '))}</p>
            <p>${reportCaption(row)}</p>
          </div>
          <div class="market-rate"><strong>${e(kgRate(row))}</strong><span> ${e(L.perKg)}</span>
            <p>${e(money(row.paisePerQuintal))} / ${e(L.units.q)}${gross !== null ? ` · ${e(L.gross)} ${e(money(gross))}` : ''}</p></div>
          ${row.variety && row.grade ? action(L.openMarket, 'market', 'scale', 'button outline',
            'data-market="' + e(row.id) + '" aria-label="' + e(L.openMarket + ' · ' + marketName(row) + ' · ' + group.variety + ' / ' + group.grade) + '"')
            : `<p class="field-hint">${e(L.cannotCompare)}</p>`}
        </div>
        ${row.min != null || row.max != null ? `<details class="market-range"><summary>${e(L.range)}</summary><p>
          ${e(row.min == null ? '—' : money(row.min))} – ${e(row.max == null ? '—' : money(row.max))} / ${e(L.units.q)}</p></details>` : ''}
        </li>`;
      }).join('')}</ul>
    </section>`).join('')}
  </section>`;
}

function reportCaption(row) {
  if (dataset.kind === 'demo') return e(L.demoTitle);
  let caption = `<time datetime="${e(row.date)}">${e(dateLabel(row.date))}</time>`;
  if (dataset.kind === 'snapshot' || dataset.kind === 'cached' || daysOld(row.date) >= 3) caption += ' · ' + e(L.older);
  else if (daysOld(row.date) === 0) caption += ' · ' + e(L.currentDay);
  return caption;
}

function comparison(local, row, total) {
  if (!row) return '';
  const localAmount = local.net ?? local.gross;
  const mandiAmount = total.net ?? total.gross;
  const longAmount = [localAmount, mandiAmount].some(amount => amount != null && money(amount).length >= 11);
  return `<div class="price-pair ${localAmount == null ? 'local-only' : ''} ${longAmount ? 'long-amounts' : ''}">
    ${localAmount == null ? '' : `<section class="price-box trader-price"><h2>${icon('trader')}${e(L.trader)}</h2><strong>${e(money(localAmount))}</strong>
      <p>${e(local.net == null ? L.gross : L.estimated)}</p></section>`}
    <section class="price-box mandi-price"><h2>${icon('mandi')}${e(marketName(row))}</h2>
      ${mandiAmount == null ? `<p>${e(L.addWeight)}</p>` : `<strong>${e(money(mandiAmount))}</strong>
        <p>${e(total.net == null ? L.gross : L.estimated)}</p>`}</section>
  </div>
  ${total.difference != null ? `<p class="difference-banner ${total.difference < 0 ? 'difference-lower' : ''}">${total.difference ?
    `<strong>${e(money(Math.abs(total.difference)))}</strong> ${e(total.difference > 0 ? L.more : L.less)}` : e(L.same)}</p>` : ''}
  ${local.net < 0 || total.net < 0 ? `<p class="field-hint">${e(L.belowZero)}</p>` : ''}`;
}

function priceDetails(row, total, local) {
  return `<div class="reported-rate">
    <span>${e(dataset.kind === 'demo' ? L.exampleRate : L.reportedModal)} <strong>${e(kgRate(row))} ${e(L.perKg)}</strong> · ${e(money(row.paisePerQuintal))} / ${e(L.units.q)}</span>
    <span>${reportCaption(row)}</span>
  </div>
  <details class="price-details"><summary>${e(L.breakdown)}${icon('down')}</summary>
    <dl>
      ${total.gross == null ? '' : `<div><dt>${e(L.gross)}</dt><dd>${e(money(total.gross))}</dd></div>`}
      ${total.travelCost == null ? '' : `<div><dt>${e(L.transport)}</dt><dd>${e(money(total.travelCost))}</dd></div>`}
      ${total.sellingCost == null ? '' : `<div><dt>${e(L.selling)}</dt><dd>${e(money(total.sellingCost))}</dd></div>`}
      ${local.cost == null ? '' : `<div><dt>${e(L.localCosts)}</dt><dd>${e(money(local.cost))}</dd></div>`}
      ${row.fetchedAt ? `<div><dt>${e(L.savedDate)}</dt><dd>${e(dateLabel(indiaDate(new Date(row.fetchedAt))))}</dd></div>` : ''}
    </dl>
  </details>
  ${dataset.kind === 'demo' ? '' : `<p class="field-hint">${e(L.resultCopy)}</p>`}`;
}

function voiceWorkspace() {
  if (!updateVoice) return action(L.speakChanges, 'voice-open', 'mic', 'text-btn');
  const pending = voicePending;
  return `<form id="voice-form" class="editor result-editor">
    <div class="field"><label for="voice-entry">${e(L.speakChanges)}</label>
      <p class="field-hint" id="change-guide">${e(L.voiceChangeHint)} ${e(L.flowHint)}</p>
      <textarea id="voice-entry" rows="2" maxlength="1200" aria-describedby="change-guide">${e(voiceDraft)}</textarea></div>
    <div class="primary-actions"><button type="submit" class="button outline">${e(L.voiceReview)}</button>
      ${action(L.voiceCancel, 'voice-close')}</div>
    ${voiceIssue ? errorText('voice-issue', voiceIssue) : ''}
    ${pending ? `<div id="voice-preview" tabindex="-1"><ul>${voicePreview(pending).map(line => `<li>${e(line)}</li>`).join('')}</ul>
      ${action(L.voiceApply, 'voice-apply', 'check', 'button solid')}</div>` : ''}
  </form>`;
}

function results() {
  const list = groups();
  const row = activeMarket();
  const local = localEstimate();
  const total = estimate(row, local);
  const source = sourceLabel();
  return `${steps()}
    <div class="section-head results-head"><h1 id="stage-heading" tabindex="-1">${e(row ? L.compareTitle : L.discoveryTitle)}</h1>
      <p>${e([crops[lot.crop][lang], regions[lot.region][lang], local.grams === null ? '' : lot.quantity + ' ' + L.units[lot.quantityUnit], row ? availableClass(row.variety, L.noVariety) + ' / ' + availableClass(row.grade, L.noGrade) : ''].filter(Boolean).join(' · '))}</p></div>
    ${source ? `<p class="source-note ${dataset.kind === 'official' ? '' : 'demo-note'}">${e(source)}</p>` : ''}
    ${row ? comparison(local, row, total) : ''}
    ${!dataset ? `<p class="field-hint loading" role="status">${e(L.loading)}</p>` : ''}
    ${dataset?.kind === 'unavailable' ? `<div class="empty-state">${icon('sheet')}<div><h2>${e(L.noDataTitle)}</h2>
      <p>${e(dataset.reason === 'feed-unavailable' ? L.feedFailed : L.noData)}</p></div></div>` : ''}
    ${!row && list.length ? discovery(list, local) : ''}
    <div class="result-actions">
      ${row && local.grams === null ? action(L.addWeight, 'weight', 'scale', 'button solid') : ''}
      ${row && local.grams !== null ? action(total.net === null ? L.addCosts : L.editCosts, 'costs', 'truck',
        total.net === null ? 'button solid' : 'button outline', 'id="cost-button" aria-expanded="' + costEditor + '" aria-controls="cost-section"') : ''}
      ${row && local.grams !== null ? action(lot.offer ? L.reviseTitle : L.addOffer, 'offer', 'edit', 'button outline',
        'id="offer-button" aria-expanded="' + offerEditor + '" aria-controls="offer-section"') : ''}
      ${row && local.gross !== null && local.net === null ? action(L.addLocalCosts, 'local-costs', 'edit', 'button outline') : ''}
      ${dataset ? action(speaking ? L.listening : L.listen, 'listen', speaking ? 'stop' : 'sound', 'button outline', 'id="listen-button"') : ''}
    </div>
    <p id="voice-message" class="field-hint" aria-live="polite" ${voiceMessage ? '' : 'hidden'}>${e(voiceMessage)}</p>
    <div id="cost-section" ${row && costEditor ? '' : 'hidden'}>${row && costEditor ? costForm(row) : ''}</div>
    <div id="offer-section" ${offerEditor ? '' : 'hidden'}>${offerEditor ? offerForm() : ''}</div>
    ${row ? priceDetails(row, total, local) : ''}
    ${voiceWorkspace()}
    <div class="other-actions">
      ${row ? action(L.backToMarkets, 'markets', 'mandi') : ''}
      ${action(L.edit, 'edit', 'edit')}${action(L.newSale, 'new')}
      ${dataset?.archiveAvailable ? action(L.archiveExample, 'archive', 'sheet') : ''}
      ${dataset?.kind === 'unavailable' && priceSource !== 'demo' ? action(L.switchDemo, 'demo') : ''}
      ${dataset?.reason === 'feed-unavailable' || dataset?.kind === 'cached' ? action(L.retry, 'retry') : ''}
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
  closeVoice();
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
  extracted = new Set(saleFields.filter(field => Boolean(lot[field])));
  confirmed.clear();
  ambiguous = {};
  localCostGrams = null;
  localCostValue = '';
  composerOpen = true;
  priceSource = 'demo';
  startConfirmation();
}

function reviewTranscript() {
  const next = interpretTranscript(transcript);
  const updated = applyTranscript(lot, parsed, next.lot);
  ambiguous = next.issues;
  for (const field of saleFields) {
    if (ambiguous[field] && confirmed.has(field)) {
      updated[field] = lot[field];
      if (field === 'quantity' || field === 'offer') updated[field + 'Unit'] = lot[field + 'Unit'];
    }
    if (updated[field] && (updated[field] !== lot[field] || updated[field + 'Unit'] !== lot[field + 'Unit'])) {
      extracted.add(field);
      confirmed.delete(field);
    }
  }
  lot = updated;
  parsed = next.lot;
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
  extracted.clear();
  confirmed.clear();
  ambiguous = {};
  localCostGrams = null;
  localCostValue = '';
  closeVoice();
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

function saveLocalExpense() {
  localCostValue = lot.localCosts;
  localCostGrams = lotGrams(lot);
}

function finishDetail() {
  const field = detail;
  delete errors[field];
  delete ambiguous[field];
  extracted.delete(field);
  confirmed.add(field);
  if (field === 'localCosts') saveLocalExpense();
  detail = '';
  drawStage();
  by('tile-' + field).focus({ preventScroll: true });
}

function checkSale(submitter) {
  const invalid = validateLot(lot);
  if (submitter?.value === 'detail') {
    if (!invalid[detail] || !lot[detail]) return finishDetail();
    errors[detail] = true;
    drawStage();
    return focusEditor();
  }
  const first = saleFields.find(field => ['crop', 'region'].includes(field) ?
    invalid[field] || ambiguous[field] : Boolean(lot[field]) && invalid[field]);
  if (first) {
    errors = { [first]: true };
    detail = first;
    drawStage();
    return focusEditor();
  }
  if (detail === 'localCosts' && !invalid.localCosts) saveLocalExpense();
  saleFields.filter(field => lot[field] && !ambiguous[field]).forEach(field => confirmed.add(field));
  extracted.clear();
  errors = {};
  detail = '';
  closeVoice();
  if (priceSource === 'archive' && !lastScope.startsWith(lot.crop + '/' + lot.region + '/')) priceSource = 'government';
  step = 2;
  loadPrices(true);
}

async function loadPrices(focus = false) {
  const version = ++fetchVersion;
  const { crop, region } = lot;
  const scope = [crop, region, priceSource].join('/');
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
    const allowed = { demo: ['demo'], government: ['official', 'cached'], archive: ['snapshot'] }[priceSource];
    if (![...allowed, 'unavailable'].includes(responseData.kind) || !Array.isArray(responseData.rows)) throw new Error('Invalid price response');
  } catch {
    responseData = { kind: 'unavailable', reason: 'feed-unavailable', rows: [] };
  }
  if (version !== fetchVersion || step !== 2) return;
  dataset = responseData;

  const list = groups();
  selectedGroup = list.some(group => group.key === previousGroup) ? previousGroup : '';
  selectedMarket = activeGroup()?.rows.some(row => row.id === previousMarket) ? previousMarket : '';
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
  const local = localEstimate();
  const row = activeMarket();
  const total = estimate(row, local);
  const speakMoney = amount => format.format(amount / 100) + ' ' + L.ttsRupees;
  const lines = [dataset.kind === 'demo' ? L.ttsDemo : sourceLabel()];
  if (!row) {
    for (const group of groups()) {
      for (const market of group.rows) {
        lines.push([marketName(market), availableClass(market.variety, L.noVariety), availableClass(market.grade, L.noGrade),
          kgRate(market), L.perKg, dataset.kind === 'demo' ? '' : dateLabel(market.date)].filter(Boolean).join(', '));
      }
    }
    return lines;
  }
  if (dataset.kind !== 'demo') lines.push(dateLabel(row.date));
  lines.push([marketName(row), availableClass(row.variety, L.noVariety), availableClass(row.grade, L.noGrade),
    L.reportedModal, kgRate(row), L.perKg].join(', '));
  if (local.grams === null) return [...lines, L.addWeight];
  lines.push(format.format(local.grams / 1000) + ' ' + L.units.kg);
  if (local.gross != null) {
    lines.push(L.trader + ', ' + lot.offer + ' ' + L.ttsRupees + ' / ' + L.units[lot.offerUnit]);
    lines.push(local.net == null ? L.gross + ' ' + speakMoney(local.gross) : L.ttsIntro + ' ' + speakMoney(local.net));
    if (local.cost != null) lines.push(L.localCosts + ' ' + speakMoney(local.cost));
    else lines.push(L.addLocalCosts);
  }
  if (total.net === null) lines.push(L.gross + ' ' + speakMoney(total.gross), L.ttsMissing);
  else {
    lines.push(L.transport + ' ' + speakMoney(total.travelCost), L.selling + ' ' + speakMoney(total.sellingCost));
    lines.push(L.ttsMarket + ' ' + speakMoney(total.net));
  }
  if (total.difference != null) lines.push(total.difference ?
    speakMoney(Math.abs(total.difference)) + ' ' + (total.difference > 0 ? L.more : L.less) : L.same);
  if (local.net < 0 || total.net < 0) lines.push(L.belowZero);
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
  costs.set(row.id, { ...values, grams: lotGrams(lot) });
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

function closeVoice() {
  updateVoice = false;
  voiceDraft = '';
  voicePending = null;
  voiceIssue = '';
}

function voicePreview(pending) {
  const values = pending.values;
  const labels = [];
  if (pending.market) {
    const row = dataset?.rows.find(item => item.id === pending.market);
    if (row) labels.push(L.mandi + ' · ' + marketName(row));
  }
  if (values.crop) labels.push(L.crop + ' · ' + crops[values.crop][lang]);
  if (values.region) labels.push(L.region + ' · ' + regions[values.region][lang]);
  if (values.quantity) labels.push(L.quantity + ' · ' + values.quantity + ' ' + L.units[values.quantityUnit]);
  if (values.offer) labels.push(L.offer + ' · ₹' + values.offer + ' / ' + L.units[values.offerUnit]);
  if (values.localCosts != null) labels.push(L.localCosts + ' · ₹' + values.localCosts);
  for (const [field, value] of Object.entries(pending.costs)) labels.push(L[field] + ' · ₹' + value);
  return labels;
}

function reviewVoice() {
  voiceDraft = by('voice-entry').value;
  voicePending = null;
  voiceIssue = '';
  const sameArea = lastScope === [lot.crop, lot.region, priceSource].join('/');
  const rows = sameArea ? groups().flatMap(group => group.rows).filter(row => row.variety && row.grade) : [];
  let pending = interpretUpdate(voiceDraft, rows, lot);
  if (sameArea && pending.issues.includes('market') && activeGroup()) {
    const sameClass = interpretUpdate(voiceDraft, activeGroup().rows, lot);
    if (sameClass.market && !sameClass.issues.includes('market')) pending = sameClass;
  }
  const costChange = Object.keys(pending.costs).length > 0;
  if (!costChange && !pending.selectMarket) pending.market = '';
  if (costChange && !pending.market) pending.market = step === 2 ? selectedMarket : '';
  const contextChange = Object.entries(pending.values).some(([key, value]) =>
    (key === 'crop' || key === 'region') && lot[key] !== value);
  if (pending.issues.includes('market') || (costChange && !pending.market)) voiceIssue = L.voiceChooseMarket;
  else if (pending.issues.length) voiceIssue = L.voiceAmbiguous + ' · ' + pending.issues.map(field => L[field]).join(', ');
  else if (contextChange && (pending.market && pending.selectMarket || costChange)) voiceIssue = L.voiceDifferentArea;
  else if (!voicePreview(pending).length) voiceIssue = L.voiceUnknown;
  else voicePending = pending;
  drawStage();
  by(voicePending ? 'voice-preview' : 'voice-entry').focus();
}

function openMarket(id) {
  const match = groups().find(group => group.variety && group.grade && group.rows.some(row => row.id === id));
  if (!match) return;
  selectedGroup = match.key;
  selectedMarket = id;
  costEditor = false;
  offerEditor = false;
  costError = false;
  offerError = false;
  offerDraft = null;
}

function applyVoice() {
  if (!voicePending) return;
  const { values, market, costs: updates, selectMarket } = voicePending;
  const scopeChanged = (values.crop && values.crop !== lot.crop) || (values.region && values.region !== lot.region);
  stopVoice();
  voiceMessage = '';
  lot = { ...lot, ...values };
  for (const field of Object.keys(values)) {
    delete ambiguous[field];
    extracted.delete(field);
    confirmed.add(field);
  }
  const grams = lotGrams(lot);
  if (values.localCosts != null) saveLocalExpense();
  if (Object.keys(updates).length && market) {
    const previous = costs.get(market);
    const applicable = previous?.grams === grams ? previous : {};
    costs.set(market, { transport: applicable.transport || '', selling: applicable.selling || '', ...updates, grams });
    costDrafts.delete(market);
  }
  closeVoice();
  if (step === 2 && scopeChanged) {
    if (priceSource === 'archive') priceSource = 'government';
    return loadPrices(true);
  }
  if (market && (selectMarket || !selectedMarket)) openMarket(market);
  drawStage();
  document.querySelector('[data-action="voice-open"]')?.focus({ preventScroll: true });
  announce(L.voiceSaved);
}

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'transcript') {
    transcript = target.value;
    if (transcript !== sample.en && transcript !== sample.te) priceSource = 'government';
    by('review-button').disabled = !transcript.trim();
  } else if (target.id === 'voice-entry') {
    voiceDraft = target.value;
    voicePending = null;
    by('voice-preview')?.remove();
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

document.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'confirm-form') checkSale(event.submitter);
  else if (event.target.id === 'cost-form') saveCosts();
  else if (event.target.id === 'offer-form') saveOffer();
  else if (event.target.id === 'voice-form') reviewVoice();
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
      closeVoice();
      step = 0;
      return drawStage(true);
    case 'new': return fresh();
    case 'demo': case 'government': case 'archive':
      priceSource = link.dataset.action;
      return loadPrices(true);
    case 'retry': return loadPrices(true);
    case 'market':
      stopVoice();
      voiceMessage = '';
      closeVoice();
      openMarket(link.dataset.market);
      return drawStage(true);
    case 'markets':
      stopVoice();
      voiceMessage = '';
      closeVoice();
      selectedMarket = '';
      costEditor = false;
      offerEditor = false;
      return drawStage(true);
    case 'weight': stopVoice(); return startConfirmation('quantity');
    case 'local-costs': stopVoice(); return startConfirmation('localCosts');
    case 'voice-open':
      updateVoice = true; drawStage(); return by('voice-entry').focus();
    case 'voice-close':
      closeVoice(); drawStage(); return document.querySelector('[data-action="voice-open"]')?.focus();
    case 'voice-apply': return applyVoice();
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
