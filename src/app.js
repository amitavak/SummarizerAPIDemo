/**
 * app.js
 * -------------------------------------------------------------------------
 * UI wiring for the Summarizer API Playground. All API access goes through
 * ./summarizer-client.js; this file only handles DOM, state and rendering.
 * -------------------------------------------------------------------------
 */

import {
  AVAILABILITY,
  isSupported,
  availability,
  createSession,
  summarizeBatch,
  summarizeStream,
  measureInputUsage,
  getInputQuota,
  destroySession,
  describeSession,
  normalizeError,
} from './summarizer-client.js';

import { SAMPLES, getSample } from './samples.js';

/* ------------------------------------------------------------------ utils */
const $ = (id) => document.getElementById(id);

/** Expected-output hint table (max sizes; Chrome's implementation). */
const OUTPUT_HINTS = {
  tldr: { short: '~1 sentence', medium: '~3 sentences', long: '~5 sentences' },
  teaser: { short: '~1 sentence', medium: '~3 sentences', long: '~5 sentences' },
  'key-points': {
    short: '~3 bullet points',
    medium: '~5 bullet points',
    long: '~7 bullet points',
  },
  headline: { short: '~12 words', medium: '~17 words', long: '~22 words' },
};

const TYPES = ['tldr', 'key-points', 'teaser', 'headline'];
const LENGTHS = ['short', 'medium', 'long'];

/* ------------------------------------------------------------------ state */
let session = null;
let sessionSignature = null; // JSON of create options the session was built with
let activeController = null; // AbortController for the current run / comparison
let lastOutputText = '';
let lastOutputFormat = 'markdown';
let showingRaw = false;

/* ================================================================ logging */
function log(message, level = 'info') {
  const el = $('event-log');
  const line = document.createElement('div');
  const ts = new Date().toLocaleTimeString();
  line.innerHTML =
    `<span class="ts">${ts}</span> ` +
    `<span class="lvl-${level}">${escapeHtml(message)}</span>`;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

/* =========================================================== html helpers */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Minimal, XSS-safe markdown → HTML (input is escaped before formatting). */
function renderMarkdown(text) {
  const lines = escapeHtml(text).split(/\r?\n/);
  let html = '';
  let listType = null;
  const closeList = () => {
    if (listType) {
      html += `</${listType}>`;
      listType = null;
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    let m;
    if ((m = line.match(/^#{1,6}\s+(.*)$/))) {
      closeList();
      html += `<h4>${inlineMd(m[1])}</h4>`;
    } else if ((m = line.match(/^[-*]\s+(.*)$/))) {
      if (listType !== 'ul') {
        closeList();
        html += '<ul>';
        listType = 'ul';
      }
      html += `<li>${inlineMd(m[1])}</li>`;
    } else if ((m = line.match(/^\d+\.\s+(.*)$/))) {
      if (listType !== 'ol') {
        closeList();
        html += '<ol>';
        listType = 'ol';
      }
      html += `<li>${inlineMd(m[1])}</li>`;
    } else {
      closeList();
      html += `<p>${inlineMd(line)}</p>`;
    }
  }
  closeList();
  return html;
}

/** Inline markdown (bold / italic / code) on already-escaped text. */
function inlineMd(s) {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/* =========================================================== config reads */
function readCheckedValues(containerId) {
  return Array.from(
    $(containerId).querySelectorAll('input[type="checkbox"]:checked'),
  ).map((c) => c.value);
}

/** Core options shared by availability() and create(). */
function getCoreOptions() {
  const opts = {
    type: $('cfg-type').value,
    format: $('cfg-format').value,
    length: $('cfg-length').value,
  };
  const inLangs = readCheckedValues('cfg-input-langs');
  const ctxLangs = readCheckedValues('cfg-context-langs');
  const outLang = $('cfg-output-lang').value;
  if (inLangs.length) opts.expectedInputLanguages = inLangs;
  if (ctxLangs.length) opts.expectedContextLanguages = ctxLangs;
  if (outLang) opts.outputLanguage = outLang;
  return opts;
}

/** Full create() options = core + sharedContext + preference. */
function getCreateOptions() {
  const opts = getCoreOptions();
  const shared = $('cfg-shared').value.trim();
  const pref = $('cfg-preference').value;
  if (shared) opts.sharedContext = shared;
  if (pref) opts.preference = pref;
  return opts;
}

function currentSignature() {
  return JSON.stringify(getCreateOptions());
}

/* =============================================================== rendering */
function setBadge(state, label) {
  const badge = $('status-badge');
  badge.className = `badge badge--${state}`;
  badge.textContent = label;
}

function updateOutputHint() {
  const type = $('cfg-type').value;
  const length = $('cfg-length').value;
  const format = $('cfg-format').value;
  const size = (OUTPUT_HINTS[type] && OUTPUT_HINTS[type][length]) || '—';
  $('hint-output').textContent = `${type} · ${length} → ${size} · ${format}`;
}

function markStaleIfNeeded() {
  const stale = $('session-stale');
  if (session && sessionSignature !== currentSignature()) {
    stale.hidden = false;
  } else {
    stale.hidden = true;
  }
}

function renderOutput(text, format) {
  lastOutputText = text;
  lastOutputFormat = format;
  const rendered = $('rendered-output');
  if (format === 'markdown') {
    rendered.classList.remove('plain');
    rendered.innerHTML = renderMarkdown(text);
  } else {
    rendered.classList.add('plain');
    rendered.textContent = text;
  }
  if (showingRaw) {
    $('raw-output').textContent = text;
  }
}

function setStreamingCursor(on) {
  $('rendered-output').classList.toggle('streaming', on);
}

/* ============================================================ diagnostics */
async function refreshDiagnostics() {
  const feat = isSupported();
  setDiag('diag-feature', feat ? 'Yes' : 'No', feat ? 'ok' : 'err');

  const secure = window.isSecureContext;
  setDiag(
    'diag-secure',
    secure ? 'Yes' : 'No (needs https/localhost)',
    secure ? 'ok' : 'err',
  );

  const active = navigator.userActivation
    ? navigator.userActivation.isActive
    : 'unknown';
  setDiag(
    'diag-activation',
    active === true ? 'Active' : active === false ? 'Idle' : 'Unknown',
    active === true ? 'ok' : 'warn',
  );

  if (!feat) {
    setDiag('diag-availability', 'unsupported', 'err');
    setBadge('err', 'Unsupported');
    log('Summarizer API not found in this browser (need Chrome 138+).', 'err');
    return;
  }

  try {
    const core = getCoreOptions();
    log(`availability(${describeOptions(core)})`, 'info');
    const status = await availability(core);
    applyAvailability(status);
  } catch (err) {
    const { name, message } = normalizeError(err);
    setDiag('diag-availability', 'error', 'err');
    setBadge('err', 'Error');
    log(`availability() failed — ${name}: ${message}`, 'err');
  }
}

function applyAvailability(status) {
  const map = {
    [AVAILABILITY.AVAILABLE]: ['ok', 'ok', 'Available'],
    [AVAILABILITY.DOWNLOADABLE]: ['warn', 'download', 'Downloadable'],
    [AVAILABILITY.DOWNLOADING]: ['warn', 'download', 'Downloading'],
    [AVAILABILITY.UNAVAILABLE]: ['err', 'err', 'Unavailable'],
  };
  const [diagCls, badgeCls, label] = map[status] || ['warn', 'warn', status];
  setDiag('diag-availability', status, diagCls);
  if (!session) setBadge(badgeCls, label);
  log(`availability → ${status}`, status === 'unavailable' ? 'warn' : 'ok');
}

function setDiag(id, text, cls) {
  const el = $(id);
  el.textContent = text;
  el.className = `diag__value ${cls || ''}`.trim();
}

/** Compact one-line summary of an options object for the log. */
function describeOptions(obj) {
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? `[${v.join(',')}]` : v}`)
    .join(', ');
}

/* ================================================================ session */
async function createOrRecreateSession() {
  if (!isSupported()) {
    log('Cannot create a session: API unsupported.', 'err');
    return null;
  }
  // Tear down any previous session first.
  if (session) {
    destroySession(session);
    session = null;
    log('Previous session destroyed before recreation.', 'info');
  }

  const options = getCreateOptions();
  const controller = new AbortController();
  const progress = $('download-wrap');
  const bar = $('download-bar');
  const pct = $('download-pct');

  progress.hidden = false;
  bar.style.width = '0%';
  pct.textContent = '0%';

  setBadge('download', 'Creating…');
  log(`create(${describeOptions(options)})`, 'info');

  try {
    session = await createSession(options, {
      signal: controller.signal,
      onDownloadProgress: (fraction) => {
        const p = Math.round(fraction * 100);
        bar.style.width = `${p}%`;
        pct.textContent = `${p}%`;
        setBadge('download', `Downloading ${p}%`);
        if (p === 0 || p === 100 || p % 10 === 0) {
          log(`model download: ${p}%`, 'info');
        }
      },
    });

    sessionSignature = currentSignature();
    const info = describeSession(session);
    const quota =
      typeof info.inputQuota === 'number'
        ? `${info.inputQuota.toLocaleString()} tokens`
        : 'n/a';
    $('session-status').textContent =
      `Active session — type=${info.type}, format=${info.format}, ` +
      `length=${info.length}, inputQuota=${quota}.`;
    $('btn-destroy').disabled = false;
    setBadge('ok', 'Session ready');
    markStaleIfNeeded();
    log('Session created successfully.', 'ok');
    return session;
  } catch (err) {
    const { name, message } = normalizeError(err);
    session = null;
    $('session-status').textContent = `Session creation failed: ${message}`;
    $('btn-destroy').disabled = true;
    setBadge('err', 'Create failed');
    log(`create() failed — ${name}: ${message}`, 'err');
    return null;
  } finally {
    progress.hidden = true;
  }
}

async function ensureSession() {
  if (session && sessionSignature === currentSignature()) return session;
  if (session) log('Config changed — recreating session.', 'warn');
  return await createOrRecreateSession();
}

function destroyCurrentSession() {
  if (!session) {
    log('No session to destroy.', 'warn');
    return;
  }
  destroySession(session);
  session = null;
  sessionSignature = null;
  $('btn-destroy').disabled = true;
  $('session-status').textContent = 'No active session.';
  $('session-stale').hidden = true;
  setBadge('warn', 'No session');
  log('Session destroyed. Resources released.', 'ok');
}

/* ================================================================ running */
function setRunning(on) {
  $('run-status').className = on ? 'run-status busy' : 'run-status';
  $('run-status').textContent = on ? 'Working…' : '';
  ['btn-summarize', 'btn-stream', 'btn-compare', 'btn-create', 'btn-measure'].forEach(
    (id) => ($(id).disabled = on),
  );
  $('btn-abort').disabled = !on;
}

function getInput() {
  const text = $('source-text').value.trim();
  const context = $('call-context').value.trim() || undefined;
  return { text, context };
}

async function runBatch() {
  const { text, context } = getInput();
  if (!text) return log('Nothing to summarize — input is empty.', 'warn');

  const s = await ensureSession();
  if (!s) return;

  const controller = new AbortController();
  activeController = controller;
  setRunning(true);
  $('output-latency').textContent = '';
  const t0 = performance.now();
  log(`summarize(batch)${context ? ' + context' : ''}…`, 'info');

  try {
    const summary = await summarizeBatch(s, text, { context, signal: controller.signal });
    const ms = Math.round(performance.now() - t0);
    renderOutput(summary, $('cfg-format').value);
    $('output-latency').textContent = `${ms} ms · ${summary.length} chars`;
    log(`batch summary received in ${ms} ms.`, 'ok');
  } catch (err) {
    handleRunError(err);
  } finally {
    setRunning(false);
    activeController = null;
  }
}

async function runStreaming() {
  const { text, context } = getInput();
  if (!text) return log('Nothing to summarize — input is empty.', 'warn');

  const s = await ensureSession();
  if (!s) return;

  const controller = new AbortController();
  activeController = controller;
  setRunning(true);
  $('output-latency').textContent = '';
  setStreamingCursor(true);
  const format = $('cfg-format').value;
  const t0 = performance.now();
  let buffer = '';
  let chunks = 0;
  log(`summarizeStreaming()${context ? ' + context' : ''}…`, 'info');

  try {
    for await (const chunk of summarizeStream(s, text, {
      context,
      signal: controller.signal,
    })) {
      buffer += chunk;
      chunks += 1;
      renderOutput(buffer, format);
    }
    const ms = Math.round(performance.now() - t0);
    $('output-latency').textContent = `${ms} ms · ${chunks} chunks · ${buffer.length} chars`;
    log(`streaming complete: ${chunks} chunks in ${ms} ms.`, 'ok');
  } catch (err) {
    handleRunError(err);
  } finally {
    setStreamingCursor(false);
    setRunning(false);
    activeController = null;
  }
}

function handleRunError(err) {
  const { name, message } = normalizeError(err);
  if (name === 'AbortError') {
    log('Run aborted by user.', 'warn');
  } else {
    log(`Run failed — ${name}: ${message}`, 'err');
  }
}

function abortActive() {
  if (activeController) {
    activeController.abort();
    log('Abort requested…', 'warn');
  }
}

/* ============================================================ measure usage */
async function measureUsage() {
  const { text, context } = getInput();
  if (!text) return log('Nothing to measure — input is empty.', 'warn');

  const s = await ensureSession();
  if (!s) return;

  try {
    const used = await measureInputUsage(s, text, { context });
    const quota = getInputQuota(s);
    if (used === null) {
      $('usage-status').textContent = 'measureInputUsage() not supported here.';
      log('measureInputUsage() is not available on this session.', 'warn');
      return;
    }
    const pctOfQuota =
      quota && quota > 0 ? ` (${Math.round((used / quota) * 100)}% of quota)` : '';
    const quotaLabel = quota ? quota.toLocaleString() : 'n/a';
    $('usage-status').textContent = `${used.toLocaleString()} / ${quotaLabel} tokens${pctOfQuota}`;
    const overQuota = quota && used > quota;
    log(
      `input usage: ${used} tokens; quota: ${quotaLabel}${overQuota ? ' — EXCEEDS quota!' : ''}`,
      overQuota ? 'warn' : 'ok',
    );
  } catch (err) {
    const { name, message } = normalizeError(err);
    log(`measureInputUsage() failed — ${name}: ${message}`, 'err');
  }
}

/* ============================================================= comparison */
async function runComparison() {
  const { text, context } = getInput();
  if (!text) return log('Nothing to compare — input is empty.', 'warn');
  if (!isSupported()) return log('API unsupported — cannot run comparison.', 'err');

  const axis = $('compare-axis').value;
  const baseType = $('cfg-type').value;
  const baseLength = $('cfg-length').value;
  const types = axis === 'length' ? [baseType] : TYPES;
  const lengths = axis === 'type' ? [baseLength] : LENGTHS;
  const format = $('cfg-format').value;

  const combos = [];
  for (const type of types) for (const length of lengths) combos.push({ type, length });

  const grid = $('compare-results');
  grid.hidden = false;
  grid.innerHTML = '';
  const cells = new Map();
  for (const { type, length } of combos) {
    const cell = document.createElement('div');
    cell.className = 'compare-cell';
    cell.innerHTML =
      `<div class="compare-cell__head"><span>${type} · ${length}</span>` +
      `<span class="compare-cell__meta">…</span></div>` +
      `<div class="compare-cell__body"><span class="muted">queued</span></div>`;
    grid.appendChild(cell);
    cells.set(`${type}:${length}`, cell);
  }

  const controller = new AbortController();
  activeController = controller;
  setRunning(true);
  log(`Comparison started: ${combos.length} combo(s), axis=${axis}.`, 'info');

  // Base options carried across every combo (languages, sharedContext, format).
  const shared = $('cfg-shared').value.trim();
  const baseLangs = getCoreOptions();
  delete baseLangs.type;
  delete baseLangs.length;

  try {
    for (const { type, length } of combos) {
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const cell = cells.get(`${type}:${length}`);
      cell.querySelector('.compare-cell__body').innerHTML = '<span class="muted">running…</span>';

      const options = { ...baseLangs, type, length, format };
      if (shared) options.sharedContext = shared;

      let temp = null;
      const t0 = performance.now();
      try {
        temp = await createSession(options, { signal: controller.signal });
        const summary = await summarizeBatch(temp, text, {
          context,
          signal: controller.signal,
        });
        const ms = Math.round(performance.now() - t0);
        cell.querySelector('.compare-cell__meta').textContent = `${ms} ms`;
        cell.querySelector('.compare-cell__body').innerHTML =
          format === 'markdown' ? renderMarkdown(summary) : `<div class="mono">${escapeHtml(summary)}</div>`;
        log(`  ✓ ${type}/${length} in ${ms} ms`, 'ok');
      } catch (err) {
        const { name, message } = normalizeError(err);
        if (name === 'AbortError') throw err;
        cell.classList.add('err');
        cell.querySelector('.compare-cell__meta').textContent = name;
        cell.querySelector('.compare-cell__body').textContent = message;
        log(`  ✗ ${type}/${length} — ${name}: ${message}`, 'err');
      } finally {
        if (temp) destroySession(temp);
      }
    }
    log('Comparison finished.', 'ok');
  } catch (err) {
    const { name } = normalizeError(err);
    if (name === 'AbortError') log('Comparison aborted by user.', 'warn');
    else log(`Comparison error — ${name}.`, 'err');
  } finally {
    setRunning(false);
    activeController = null;
  }
}

/* ================================================================= inputs */
function updateCounts() {
  const text = $('source-text').value;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  $('count-words').textContent = words.toLocaleString();
  $('count-chars').textContent = text.length.toLocaleString();
}

function populateSamples() {
  const select = $('sample-select');
  for (const s of SAMPLES) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.label;
    select.appendChild(opt);
  }
}

function loadSelectedSample() {
  const id = $('sample-select').value;
  if (!id) return;
  const sample = getSample(id);
  if (!sample) return;
  $('source-text').value = sample.text;
  $('call-context').value = sample.context || '';
  updateCounts();

  // Convenience: ensure the sample's language is an expected input language.
  const box = $('cfg-input-langs').querySelector(`input[value="${sample.lang}"]`);
  if (box && !box.checked) {
    box.checked = true;
    log(`Enabled '${sample.lang}' in expectedInputLanguages for this sample.`, 'info');
  }
  markStaleIfNeeded();
  log(`Loaded sample: ${sample.label}.`, 'ok');
}

function toggleRaw() {
  showingRaw = !showingRaw;
  $('raw-output').hidden = !showingRaw;
  $('rendered-output').hidden = showingRaw;
  $('btn-toggle-raw').textContent = showingRaw ? 'View rendered' : 'View raw';
  if (showingRaw) $('raw-output').textContent = lastOutputText;
}

async function copyOutput() {
  if (!lastOutputText) return;
  try {
    await navigator.clipboard.writeText(lastOutputText);
    log('Summary copied to clipboard.', 'ok');
  } catch {
    log('Clipboard copy was blocked by the browser.', 'warn');
  }
}

/* =================================================================== init */
function wireEvents() {
  $('btn-recheck').addEventListener('click', refreshDiagnostics);
  $('btn-create').addEventListener('click', createOrRecreateSession);
  $('btn-destroy').addEventListener('click', destroyCurrentSession);
  $('btn-summarize').addEventListener('click', runBatch);
  $('btn-stream').addEventListener('click', runStreaming);
  $('btn-abort').addEventListener('click', abortActive);
  $('btn-compare').addEventListener('click', runComparison);
  $('btn-measure').addEventListener('click', measureUsage);
  $('btn-load-sample').addEventListener('click', loadSelectedSample);
  $('sample-select').addEventListener('change', loadSelectedSample);
  $('btn-toggle-raw').addEventListener('click', toggleRaw);
  $('btn-copy').addEventListener('click', copyOutput);
  $('btn-clear-log').addEventListener('click', () => ($('event-log').innerHTML = ''));

  $('source-text').addEventListener('input', updateCounts);

  // Config changes: refresh hint + stale marker; re-check availability when
  // a capability-affecting option changes.
  ['cfg-type', 'cfg-length', 'cfg-format'].forEach((id) =>
    $(id).addEventListener('change', () => {
      updateOutputHint();
      markStaleIfNeeded();
    }),
  );
  ['cfg-preference', 'cfg-shared'].forEach((id) =>
    $(id).addEventListener('input', markStaleIfNeeded),
  );
  ['cfg-type', 'cfg-length', 'cfg-format', 'cfg-output-lang'].forEach((id) =>
    $(id).addEventListener('change', refreshDiagnostics),
  );
  ['cfg-input-langs', 'cfg-context-langs'].forEach((id) =>
    $(id).addEventListener('change', () => {
      markStaleIfNeeded();
      refreshDiagnostics();
    }),
  );
}

function init() {
  populateSamples();
  wireEvents();
  updateOutputHint();
  updateCounts();
  log('Playground ready.', 'ok');
  refreshDiagnostics();
}

document.addEventListener('DOMContentLoaded', init);
