// End-to-end check in headless Chrome, using the DevTools protocol directly
// (no npm dependencies). Drives the real page, asserts on the DOM and saves
// screenshots at phone and laptop sizes.
//
// Usage:  npm start   (in another terminal)
//         node scripts/browser-check.mjs [screenshot-dir]
//
// Set CHROME_PATH if Chrome/Edge is not in a standard location.

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const URL_UNDER_TEST = process.env.URL || 'http://localhost:8080/';
const OUT = resolve(process.argv[2] || 'screenshots');
mkdirSync(OUT, { recursive: true });

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath) throw new Error('Chrome not found; set CHROME_PATH');

const PORT = 9333;
const profile = mkdtempSync(join(tmpdir(), 'cin-check-'));
const chrome = spawn(chromePath, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Could not connect to Chrome');
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const pageErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve: res, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : res(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    pageErrors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    pageErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  }
});
const send = (method, params = {}) =>
  new Promise((res, reject) => {
    const id = nextId++;
    pending.set(id, { resolve: res, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function waitFor(expression, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await evaluate(expression)) return Date.now() - t0;
    await sleep(50);
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}
async function viewport(width, height, mobile = false) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
}
async function load() {
  await send('Page.navigate', { url: URL_UNDER_TEST });
  await waitFor(`document.readyState === 'complete' && !!document.getElementById('identifiers')`);
  await evaluate(`document.fonts.ready.then(() => true)`);
}
async function shot(name, fullPage = true) {
  const params = { format: 'png', captureBeyondViewport: fullPage };
  if (fullPage) {
    const { cssContentSize } = await send('Page.getLayoutMetrics');
    params.clip = { x: 0, y: 0, width: cssContentSize.width, height: Math.min(cssContentSize.height, 6000), scale: 1 };
  }
  const { data } = await send('Page.captureScreenshot', params);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}
const setInput = (text) => evaluate(`(() => { const t = document.getElementById('identifiers'); t.value = ${JSON.stringify(text)}; t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const click = (selector) => evaluate(`(() => { document.querySelector(${JSON.stringify(selector)}).click(); return true; })()`);
const resultsShown = `!document.getElementById('results').hidden`;

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}
function expect(cond, message) {
  if (!cond) throw new Error(message);
}

await send('Page.enable');
await send('Runtime.enable');

// ---------------------------------------------------------------------------
console.log(`Testing ${URL_UNDER_TEST}`);

for (const [label, w, h, mobile] of [['laptop', 1366, 860, false], ['small-laptop', 1024, 768, false], ['tablet', 768, 1024, true], ['phone', 390, 844, true]]) {
  console.log(`\n${label} (${w}×${h})`);
  await viewport(w, h, mobile);
  await load();

  await check('empty state is shown with the CIN anatomy', async () => {
    const r = await evaluate(`({ empty: !document.getElementById('empty-state').hidden, results: !document.getElementById('results').hidden, segs: document.querySelectorAll('.anatomy__seg').length })`);
    expect(r.empty && !r.results && r.segs === 6, JSON.stringify(r));
  });
  await check('no horizontal scrolling', async () => {
    const r = await evaluate(`[document.documentElement.scrollWidth, window.innerWidth]`);
    expect(r[0] <= r[1], `scrollWidth ${r[0]} > viewport ${r[1]}`);
  });
  await shot(`${label}-1-empty`);

  await check('checking empty input explains what to do', async () => {
    await click('#check-button');
    const r = await evaluate(`({ shown: !document.getElementById('form-message').hidden, text: document.getElementById('form-message').textContent, focus: document.activeElement.id })`);
    expect(r.shown && /at least one/.test(r.text) && r.focus === 'identifiers', JSON.stringify(r));
  });
  await check('whitespace-only input is treated as empty', async () => {
    await setInput('   \n\n\t  \n');
    await click('#check-button');
    expect(await evaluate(`!document.getElementById('form-message').hidden && document.getElementById('results').hidden`), 'expected message, no results');
  });

  await check('mixed example: counts, duplicates, blank lines', async () => {
    await click('#example-button');
    await waitFor(resultsShown);
    const r = await evaluate(`({
      summary: document.getElementById('summary-text').textContent,
      meta: document.getElementById('summary-meta').textContent,
      items: document.querySelectorAll('#result-list > li').length,
      valid: document.querySelector('[data-count=valid]').textContent,
      warning: document.querySelector('[data-count=warning]').textContent,
      invalid: document.querySelector('[data-count=invalid]').textContent,
    })`);
    expect(r.items === 9, `items ${r.items}`);
    expect(r.valid === '3' && r.warning === '1' && r.invalid === '5', JSON.stringify(r));
    expect(/1 repeated line/.test(r.meta) && /1 blank line ignored/.test(r.meta), r.meta);
    expect(/4 of 9 identifiers have a valid format/.test(r.summary), r.summary);
  });
  await check('invalid characters are highlighted and a fix is offered', async () => {
    const r = await evaluate(`(() => {
      const li = [...document.querySelectorAll('#result-list > li')].find((x) => x.textContent.includes('PTCOO4531') || x.querySelector('.id')?.getAttribute('aria-label') === 'U63040GA2006PTCOO4531');
      return { marks: [...li.querySelectorAll('mark')].map((m) => m.textContent).join(''), suggestion: li.querySelector('.suggestion code')?.textContent };
    })()`);
    expect(r.marks === 'OO' && r.suggestion === 'U63040GA2006PTC004531', JSON.stringify(r));
  });
  await check('LLP shows company-only fields as not applicable', async () => {
    const r = await evaluate(`(() => {
      const li = [...document.querySelectorAll('#result-list > li')].find((x) => x.querySelector('.id').textContent === 'AAB-4321');
      return [...li.querySelectorAll('.fields > div')].map((d) => d.querySelector('dt').textContent + '=' + d.querySelector('dd').firstChild.textContent).join('; ');
    })()`);
    expect(/Listing status=Not applicable/.test(r) && /Company type=Not applicable/.test(r) && /State=Not in the LLPIN/.test(r), r);
  });
  await check('page never claims an identifier is registered or active', async () => {
    const t = await evaluate(`document.getElementById('results').innerText.toLowerCase()`);
    expect(!/\b(is|are) (registered|active)\b|\bverified\b/.test(t), 'found a registration claim');
    expect(/official record: not checked/.test(t), 'missing "not checked" label');
  });
  await check('no horizontal scrolling with results', async () => {
    const r = await evaluate(`[document.documentElement.scrollWidth, window.innerWidth]`);
    expect(r[0] <= r[1], `scrollWidth ${r[0]} > viewport ${r[1]}`);
  });
  await evaluate(`window.scrollTo(0, 0)`);
  await shot(`${label}-2-mixed-results`);
  await evaluate(`document.getElementById('summary-text').scrollIntoView()`);
  await shot(`${label}-2b-results-viewport`, false);
  await evaluate(`document.querySelector('.suggestion').scrollIntoView({ block: 'center' })`);
  await shot(`${label}-2c-invalid-viewport`, false);

  await check('"Use this in the list" applies the suggestion and re-checks', async () => {
    await click('.suggestion button');
    await waitFor(`document.getElementById('identifiers').value.includes('U63040GA2006PTC004531')`);
    await waitFor(`document.querySelector('[data-count=invalid]').textContent === '4'`);
  });

  await check('filter to invalid only', async () => {
    await click('input[name=filter][value=invalid]');
    const r = await evaluate(`[...document.querySelectorAll('#result-list > li')].every((li) => li.classList.contains('result--invalid')) && document.querySelectorAll('#result-list > li').length`);
    expect(r === 4, `got ${r}`);
    await click('input[name=filter][value=all]');
  });
  await check('find in results', async () => {
    await evaluate(`(() => { const s = document.getElementById('search'); s.value = 'aab'; s.dispatchEvent(new Event('input')); })()`);
    await waitFor(`document.querySelectorAll('#result-list > li').length === 1`);
    await evaluate(`(() => { const s = document.getElementById('search'); s.value = 'zzzz'; s.dispatchEvent(new Event('input')); })()`);
    await waitFor(`!document.getElementById('no-matches').hidden`);
    await evaluate(`(() => { const s = document.getElementById('search'); s.value = ''; s.dispatchEvent(new Event('input')); })()`);
    await waitFor(`document.querySelectorAll('#result-list > li').length === 9`);
  });
  await check('editing the list shows the "check again" banner', async () => {
    await evaluate(`(() => { const t = document.getElementById('identifiers'); t.value += '\\nAAA-0001'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    expect(await evaluate(`!document.getElementById('stale-banner').hidden`), 'banner hidden');
  });
  await check('"Line N" selects that line in the input', async () => {
    await click('[data-action=edit][data-line="7"]');
    const r = await evaluate(`(() => { const t = document.getElementById('identifiers'); return t.value.slice(t.selectionStart, t.selectionEnd); })()`);
    expect(r === 'U63040GA2006PTC004531', `selected "${r}"`);
  });

  await check('clear resets to the empty state', async () => {
    await click('#clear-button');
    const r = await evaluate(`({ v: document.getElementById('identifiers').value, empty: !document.getElementById('empty-state').hidden, results: !document.getElementById('results').hidden })`);
    expect(r.v === '' && r.empty && !r.results, JSON.stringify(r));
  });

  if (label === 'laptop') {
    await check('very long list: 20,000 lines stays responsive and paginates', async () => {
      const lines = [];
      for (let i = 0; i < 20000; i++) {
        if (i % 10 === 0) lines.push('');
        else if (i % 7 === 0) lines.push('L17110MH1973PLC019786'); // duplicate
        else if (i % 5 === 0) lines.push(`AAB-${String(i % 10000).padStart(4, '0')}`);
        else if (i % 13 === 0) lines.push(`U72200KA2016PTC${String(i).padStart(5, '0')}`); // too short
        else lines.push(`U72200KA2016PTC${String(i).padStart(6, '0')}`);
      }
      await setInput(lines.join('\n'));
      const t0 = Date.now();
      await click('#check-button');
      await waitFor(resultsShown, 30000);
      const ms = Date.now() - t0;
      const r = await evaluate(`({ items: document.querySelectorAll('#result-list > li').length, more: document.getElementById('more-button').textContent, meta: document.getElementById('summary-meta').textContent })`);
      console.log(`       checked in ${ms} ms; ${r.meta}`);
      expect(r.items === 100, `rendered ${r.items}`);
      expect(/Show 100 more/.test(r.more), r.more);
      expect(ms < 5000, `took ${ms} ms`);
      await click('#more-button');
      expect(await evaluate(`document.querySelectorAll('#result-list > li').length`) === 200, 'show more failed');
    });
    await evaluate(`window.scrollTo(0, 0)`);
    await shot(`${label}-3-long-list`, false);

    await check('over 50,000 lines: extra lines are skipped and the user is told', async () => {
      await evaluate(`(() => { const t = document.getElementById('identifiers'); t.value = Array.from({ length: 50010 }, (_, i) => 'AAB-' + String(i % 10000).padStart(4, '0')).join('\\n'); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await click('#check-button');
      await waitFor(`!document.getElementById('results').hidden && /skipped/.test(document.getElementById('summary-meta').textContent)`, 30000);
    });

    await check('user input is escaped, not rendered as HTML', async () => {
      await setInput('<img src=x onerror="window.__xss=1">\n<b>AAB-1234</b>');
      await click('#check-button');
      await waitFor(resultsShown);
      const r = await evaluate(`({ xss: window.__xss === 1, imgs: document.querySelectorAll('#result-list img').length })`);
      expect(!r.xss && r.imgs === 0, JSON.stringify(r));
    });
  }
}

await check('no JavaScript errors on the page', async () => {
  expect(pageErrors.length === 0, pageErrors.join('\n'));
});

console.log(`\n${passed} passed, ${failed} failed. Screenshots in ${OUT}`);
ws.close();
chrome.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
process.exit(failed ? 1 : 0);
