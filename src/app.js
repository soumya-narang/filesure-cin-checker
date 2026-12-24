// UI layer: reads the textarea, runs the validator in chunks, renders results.
// All parsing/validation lives in validator.js; this file only presents it.

import { createBatch, splitLines, CIN_SEGMENTS } from './validator.js';
import { toCsv } from './export.js';

const MAX_LINES = 50000;
const PROGRESS_THRESHOLD = 2000; // lists longer than this are checked in time slices with a progress bar
const SLICE_MS = 30; // work per slice before yielding to the browser, so the page never freezes noticeably
// Results rendered per "page": fewer on phones, where each card is tall and CPUs are slower.
const pageSize = () => (window.matchMedia('(max-width: 600px)').matches ? 50 : 100);
const MCA_MASTER_DATA_URL = 'https://www.mca.gov.in/content/mca/global/en/mca/master-data/MDS.html';

const EXAMPLE = [
  'L17110MH1973PLC019786',
  'U40109UR2001SGC025867',
  'AAB-4321',
  '  aab4321  ',
  '',
  'L21091KA2019OPC141331',
  'U63040GA2006PTCOO4531',
  'L17110XX1973PLC019786',
  'U99999AP9999PLC048204',
  'AB-12345',
  'ABCDE1234F',
].join('\n');

const SEGMENT_FOR_FIELD = {
  listing: 'listing',
  industry: 'industry',
  state: 'state',
  year: 'year',
  companyType: 'classification',
  registration: 'registration',
};

const KIND_LABEL = { cin: 'CIN', llpin: 'LLPIN', unknown: 'Not recognised' };
const STATUS_LABEL = { valid: 'Valid format', warning: 'Valid format, review', invalid: 'Invalid' };

// ---------------------------------------------------------------------------
// Elements & state
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const el = {
  form: $('check-form'),
  textarea: $('identifiers'),
  lineCount: $('line-count'),
  checkButton: $('check-button'),
  exampleButton: $('example-button'),
  clearButton: $('clear-button'),
  formMessage: $('form-message'),
  status: $('status'),
  empty: $('empty-state'),
  progress: $('progress'),
  progressLabel: $('progress-label'),
  progressFill: $('progress-fill'),
  progressBar: document.querySelector('.progress__bar'),
  results: $('results'),
  stale: $('stale-banner'),
  summaryText: $('summary-text'),
  summaryMeta: $('summary-meta'),
  list: $('result-list'),
  noMatches: $('no-matches'),
  more: $('more-button'),
  search: $('search'),
  download: $('download-button'),
};

const state = {
  entries: [],
  summary: null,
  truncated: 0,
  filter: 'all',
  query: '',
  filtered: [],
  shown: 0,
  checkedText: null,
  runId: 0,
};

// ---------------------------------------------------------------------------
// Input handling
// ---------------------------------------------------------------------------

let countTimer;
el.textarea.addEventListener('input', () => {
  hideFormMessage();
  clearTimeout(countTimer);
  // Debounced: reading and comparing a very large textarea on every keystroke is costly.
  countTimer = setTimeout(() => {
    updateLineCount();
    if (state.checkedText !== null) el.stale.hidden = el.textarea.value === state.checkedText;
  }, 120);
});

el.textarea.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    runCheck();
  }
});

el.form.addEventListener('submit', (e) => {
  e.preventDefault();
  runCheck();
});

el.exampleButton.addEventListener('click', loadExample);
el.clearButton.addEventListener('click', clearAll);

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'example') loadExample();
  else if (action === 'recheck') runCheck();
  else if (action === 'edit') selectLine(Number(target.dataset.line));
  else if (action === 'use-suggestion') applySuggestion(Number(target.dataset.id));
  else if (action === 'copy') copyIdentifier(target);
});

function updateLineCount() {
  const lines = splitLines(el.textarea.value);
  const filled = lines.reduce((n, l) => n + (l.trim() ? 1 : 0), 0);
  el.lineCount.textContent = filled === 0 ? 'No lines yet' : `${fmt(filled)} ${filled === 1 ? 'line' : 'lines'}`;
}

function loadExample() {
  el.textarea.value = EXAMPLE;
  updateLineCount();
  runCheck();
}

function clearAll() {
  state.runId++;
  el.textarea.value = '';
  state.entries = [];
  state.summary = null;
  state.checkedText = null;
  el.search.value = '';
  state.query = '';
  setFilter('all');
  updateLineCount();
  hideFormMessage();
  el.results.hidden = true;
  el.progress.hidden = true;
  el.empty.hidden = false;
  setBusy(false);
  announce('Cleared.');
  el.textarea.focus();
}

function showFormMessage(text) {
  el.formMessage.textContent = text;
  el.formMessage.hidden = false;
}
function hideFormMessage() {
  el.formMessage.hidden = true;
}

// ---------------------------------------------------------------------------
// Running the check (chunked so long lists keep the page responsive)
// ---------------------------------------------------------------------------

async function runCheck() {
  const text = el.textarea.value;
  if (!text.trim()) {
    showFormMessage('Paste at least one CIN or LLPIN, one per line, then check again.');
    el.textarea.focus();
    return;
  }
  hideFormMessage();

  const runId = ++state.runId;
  setBusy(true);

  // For very large pastes, show feedback before the (blocking) split into lines.
  const large = text.length > 40000;
  if (large) {
    showProgressPanel('Preparing the list…');
    await nextFrame();
    if (runId !== state.runId) return;
  }

  let lines = splitLines(text);
  let truncated = 0;
  if (lines.length > MAX_LINES) {
    truncated = lines.length - MAX_LINES;
    lines = lines.slice(0, MAX_LINES);
  }

  const batch = createBatch();
  const showProgress = large || lines.length > PROGRESS_THRESHOLD;
  if (showProgress) {
    showProgressPanel();
    setProgress(0, lines.length);
  }

  // Short lists are checked in one go. Long ones are checked in ~30 ms slices,
  // yielding to the browser between slices so scrolling and taps stay responsive.
  let i = 0;
  while (i < lines.length) {
    const deadline = performance.now() + SLICE_MS;
    do {
      const stop = Math.min(i + 200, lines.length);
      for (; i < stop; i++) batch.add(lines[i], i + 1);
    } while (i < lines.length && (!showProgress || performance.now() < deadline));
    if (showProgress) {
      setProgress(i, lines.length);
      await nextFrame();
      if (runId !== state.runId) return; // cancelled by Clear or a newer run
    }
  }

  state.entries = batch.entries;
  state.summary = batch.summary();
  state.truncated = truncated;
  state.checkedText = text;

  el.progress.hidden = true;
  el.empty.hidden = true;
  el.results.hidden = false;
  el.stale.hidden = true;
  setBusy(false);

  renderSummary();
  applyFilter();
  const s = state.summary;
  // Screen-reader users don't see the coloured filter counts, so the announcement includes them.
  announce(`${el.summaryText.textContent} ${fmt(s.valid)} valid, ${fmt(s.warning)} to review, ${fmt(s.invalid)} invalid. ${el.summaryMeta.textContent}`);

  if (window.matchMedia('(max-width: 959px)').matches) {
    el.results.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

function setBusy(busy) {
  el.checkButton.disabled = busy;
  el.checkButton.textContent = busy ? 'Checking…' : 'Check identifiers';
}

function showProgressPanel(label) {
  el.empty.hidden = true;
  el.results.hidden = true;
  el.progress.hidden = false;
  if (label) {
    el.progressLabel.textContent = label;
    el.progressFill.style.width = '0%';
  }
}

function setProgress(done, total) {
  const pct = Math.round((done / total) * 100);
  el.progressLabel.textContent = `Checking ${fmt(done)} of ${fmt(total)} lines…`;
  el.progressFill.style.width = `${pct}%`;
  el.progressBar.setAttribute('aria-valuenow', String(pct));
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------------------
// Summary, filters, search
// ---------------------------------------------------------------------------

function renderSummary() {
  const s = state.summary;
  // The headline states only what was checked; the filter chips right below it
  // carry the valid / to review / invalid counts, so they aren't repeated here.
  el.summaryText.textContent = `${fmt(s.unique)} ${s.unique === 1 ? 'identifier' : 'identifiers'} checked`;

  const parts = [];
  const kinds = [];
  if (s.cin) kinds.push(`${fmt(s.cin)} ${s.cin === 1 ? 'CIN' : 'CINs'}`);
  if (s.llpin) kinds.push(`${fmt(s.llpin)} ${s.llpin === 1 ? 'LLPIN' : 'LLPINs'}`);
  const other = s.unique - s.cin - s.llpin;
  if (other) kinds.push(`${fmt(other)} not recognised`);
  parts.push(`${joinList(kinds)}.`);
  if (s.duplicates) parts.push(`${fmt(s.duplicates)} repeated ${s.duplicates === 1 ? 'line was' : 'lines were'} grouped with the first occurrence.`);
  if (s.blankLines) parts.push(`${fmt(s.blankLines)} blank ${s.blankLines === 1 ? 'line' : 'lines'} ignored.`);
  if (state.truncated) parts.push(`Only the first ${fmt(MAX_LINES)} lines were checked; ${fmt(state.truncated)} more were skipped.`);
  el.summaryMeta.textContent = parts.join(' ');

  for (const key of ['all', 'valid', 'warning', 'invalid']) {
    document.querySelector(`[data-count="${key}"]`).textContent = fmt(key === 'all' ? s.unique : s[key]);
  }
}

document.querySelectorAll('input[name="filter"]').forEach((input) => {
  input.addEventListener('change', () => {
    state.filter = input.value;
    applyFilter();
  });
});

let searchTimer;
el.search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = el.search.value.trim().toUpperCase();
    applyFilter();
  }, 150);
});

function setFilter(value) {
  state.filter = value;
  document.querySelector(`input[name="filter"][value="${value}"]`).checked = true;
}

function applyFilter() {
  const q = state.query.replace(/\s+/g, '');
  state.filtered = state.entries.filter((e) => {
    if (state.filter !== 'all' && e.result.status !== state.filter) return false;
    if (q && !e.result.normalized.includes(q) && !e.result.input.toUpperCase().includes(q)) return false;
    return true;
  });
  state.shown = 0;
  el.list.innerHTML = '';
  renderMore();
  el.noMatches.hidden = state.filtered.length > 0;
  el.download.textContent = `Download CSV (${fmt(state.filtered.length)})`;
  el.download.disabled = state.filtered.length === 0;
}

el.more.addEventListener('click', () => {
  const firstNew = state.shown;
  renderMore();
  // Move focus to the first newly shown result for keyboard users.
  const item = el.list.children[firstNew];
  if (item) {
    item.setAttribute('tabindex', '-1');
    item.focus({ preventScroll: false });
  }
});

function renderMore() {
  const size = pageSize();
  const next = state.filtered.slice(state.shown, state.shown + size);
  el.list.insertAdjacentHTML('beforeend', next.map(renderEntry).join(''));
  state.shown += next.length;
  const remaining = state.filtered.length - state.shown;
  el.more.hidden = remaining <= 0;
  if (remaining > 0) {
    el.more.textContent = `Show ${fmt(Math.min(size, remaining))} more (${fmt(remaining)} not shown)`;
  }
}

// ---------------------------------------------------------------------------
// Rendering one entry
// ---------------------------------------------------------------------------

function renderEntry(entry) {
  const r = entry.result;
  const id = renderIdentifier(r);
  const issues = [
    ...r.errors.map((x) => issue('error', x.message)),
    ...r.warnings.map((x) => issue('warning', x.message)),
    ...r.notes.map((x) => issue('note', x.message)),
  ].join('');

  const suggestion = r.suggestion
    ? `<div class="suggestion"><span>Did you mean <code>${esc(r.suggestion)}</code>?</span>
         <button type="button" class="button button--link" data-action="use-suggestion" data-id="${entry.id}">Use this in the list</button></div>`
    : '';

  const fields = r.fields.length && (r.status !== 'invalid' || r.kind === 'cin')
    ? `<dl class="fields">${r.fields.map((f) => renderField(f, r.kind)).join('')}</dl>`
    : '';

  const official = r.status !== 'invalid'
    ? `<div class="official">
         <span><span class="official__label">Official record:</span> not checked by this tool.</span>
         <button type="button" class="button button--link" data-action="copy" data-id="${entry.id}">Copy ${KIND_LABEL[r.kind]}</button>
         <a href="${MCA_MASTER_DATA_URL}" target="_blank" rel="noopener">Look up on MCA (free login needed)<span class="visually-hidden">, opens in a new tab</span></a>
       </div>`
    : '';

  return `<li class="result result--${r.status}">
    <div class="result__head">
      ${id}
      <span class="badge badge--${r.status}">${STATUS_LABEL[r.status]}</span>
      <span class="result__kind">${KIND_LABEL[r.kind]}</span>
      ${renderLines(entry.lines)}
    </div>
    ${issues ? `<ul class="issues">${issues}</ul>` : ''}
    ${suggestion}
    ${fields}
    ${official}
  </li>`;
}

function renderIdentifier(r) {
  const shown = r.normalized || r.input;
  if (!shown) return '<span class="id id--empty">(empty)</span>';

  if (r.kind === 'cin' && r.segments) {
    const segs = r.segments.map((seg) => {
      const def = CIN_SEGMENTS.find((d) => d.key === seg.key);
      let inner;
      if (seg.ok) {
        inner = esc(seg.text);
      } else {
        // Mark the characters of the wrong type; if all have the right type, the
        // segment's value itself is the problem, so mark the whole segment.
        const wrongType = [...seg.text].map((c) => (def.kind === 'digit' ? !/[0-9]/.test(c) : !/[A-Z]/.test(c)));
        const anyWrong = wrongType.some(Boolean);
        inner = [...seg.text].map((c, i) => (!anyWrong || wrongType[i] ? `<mark>${esc(c)}</mark>` : esc(c))).join('');
      }
      return `<span class="id__seg seg-${seg.key}${seg.ok ? '' : ' id__seg--bad'}" title="${esc(seg.label)}">${inner}</span>`;
    });
    return `<code class="id" aria-label="${esc(shown)}">${segs.join('')}</code>`;
  }
  return `<code class="id">${esc(shown)}</code>`;
}

function renderField(f, kind) {
  const seg = kind === 'cin' ? SEGMENT_FOR_FIELD[f.key] : null;
  const segAttr = seg ? ` data-seg="${seg}"` : '';
  return `<div class="f-${f.key} is-${f.state}${seg ? ` seg-${seg}` : ''}"${segAttr}>
    <dt>${esc(f.label)}</dt>
    <dd>${esc(f.value)}${f.detail ? `<small>${esc(f.detail)}</small>` : ''}</dd>
  </div>`;
}

function renderLines(lines) {
  const first = `<button type="button" class="button button--link" data-action="edit" data-line="${lines[0]}" aria-label="Edit line ${lines[0]} in the list">Line ${fmt(lines[0])}</button>`;
  if (lines.length === 1) return `<span class="result__lines">${first}</span>`;
  const rest = lines.slice(1);
  const listed = rest.slice(0, 4).map(fmt).join(', ');
  const more = rest.length > 4 ? ` and ${fmt(rest.length - 4)} more` : '';
  return `<span class="result__lines">${first}<span class="result__dupe" title="Repeated on line${rest.length === 1 ? '' : 's'} ${esc(rest.join(', '))}">×${lines.length}</span><span>also line${rest.length === 1 ? '' : 's'} ${listed}${more}</span></span>`;
}

const issue = (type, message) => `<li class="issue issue--${type}">${esc(message)}</li>`;

// ---------------------------------------------------------------------------
// Actions on results
// ---------------------------------------------------------------------------

/** Select a line in the textarea so the user can fix it in place. */
function selectLine(lineNumber) {
  const lines = splitLines(el.textarea.value);
  if (!lineNumber || lineNumber > lines.length) return;
  let start = 0;
  for (let i = 0; i < lineNumber - 1; i++) start += lines[i].length + 1;
  const end = start + lines[lineNumber - 1].length;
  el.textarea.focus({ preventScroll: true });
  el.textarea.setSelectionRange(start, end);
  const lineHeight = parseFloat(getComputedStyle(el.textarea).lineHeight) || 24;
  el.textarea.scrollTop = Math.max(0, (lineNumber - 3) * lineHeight);
  el.textarea.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
}

function applySuggestion(entryId) {
  const entry = state.entries[entryId];
  if (!entry?.result.suggestion) return;
  const lines = splitLines(el.textarea.value);
  for (const n of entry.lines) {
    if (lines[n - 1] !== undefined) lines[n - 1] = entry.result.suggestion;
  }
  el.textarea.value = lines.join('\n');
  updateLineCount();
  runCheck();
  announce(`Replaced with ${entry.result.suggestion} and checked again.`);
}

async function copyIdentifier(button) {
  const entry = state.entries[Number(button.dataset.id)];
  if (!entry) return;
  const text = entry.result.normalized;
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed: select the identifier instead';
  }
  announce(button.textContent);
  setTimeout(() => (button.textContent = original), 1600);
}

el.download.addEventListener('click', () => {
  const csv = '\uFEFF' + toCsv(state.filtered); // BOM so Excel reads UTF-8
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cin-llpin-check-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function announce(text) {
  el.status.textContent = '';
  requestAnimationFrame(() => (el.status.textContent = text));
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const numberFormat = new Intl.NumberFormat('en-IN');
function fmt(n) {
  return numberFormat.format(n);
}

function joinList(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

updateLineCount();
