#!/usr/bin/env node
/**
 * Post-deploy runtime smoke test: loads every Duncit console and website of
 * the deployed environment in a real browser and fails on runtime errors.
 *
 *   node scripts/runtime-smoke.mjs --server https://staging.server.duncit.com \
 *     [--restarted "server tech crm"] [--release <git sha>] [--strict] [--out smoke.json]
 *
 * The page list is the server's own /status/services catalogue for that
 * environment, so a new console is smoke-tested the day it joins the status
 * page. The rules for what counts as a failure live in lib/runtime-smoke.mjs.
 *
 * Safe against production: every visit is anonymous, nothing is clicked or
 * typed, and the browser announces itself as DuncitRuntimeSmoke so its page
 * views can be told apart. It cannot pay, notify or create anything a
 * signed-out visitor cannot.
 *
 * Playwright is not a workspace dependency (the deploy job never installs the
 * workspace): CI installs it into PLAYWRIGHT_DIR and this script loads it from
 * there.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  judgeConsole,
  judgePageError,
  judgeResponse,
  pagesToCheck,
  parseServiceList,
  toMarkdown,
  verdict,
} from './lib/runtime-smoke.mjs';

const PAGE_TIMEOUT_MS = 45_000;
/** Time after `load` for lazy chunks and first API calls to land. */
const SETTLE_MS = 6_000;
const CONCURRENCY = 4;
const USER_AGENT_TAG = 'DuncitRuntimeSmoke/1.0';

const { values: args } = parseArgs({
  options: {
    server: { type: 'string' },
    restarted: { type: 'string', default: '' },
    release: { type: 'string', default: '' },
    strict: { type: 'boolean', default: false },
    out: { type: 'string', default: '' },
  },
});

if (!args.server) {
  console.error('runtime-smoke: --server is required');
  process.exit(2);
}
const serverUrl = args.server.replace(/\/+$/, '');
const apiOrigin = new URL(serverUrl).origin;

function loadPlaywright() {
  const dir = process.env.PLAYWRIGHT_DIR;
  if (!dir) throw new Error('PLAYWRIGHT_DIR is not set: install playwright there first');
  return createRequire(path.join(path.resolve(dir), 'noop.js'))('playwright');
}

async function getJson(url) {
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT_TAG } });
  const body = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, body };
}

/** The catalogue fetch, retried: a just-restarted API can answer 502 for a few seconds. */
async function getCatalogue() {
  let last = { status: 'unreachable', ok: false, body: null };
  for (let attempt = 1; attempt <= 5; attempt++) {
    last = await getJson(`${serverUrl}/status/services`).catch((error) => ({ status: error.message, ok: false }));
    if (last.ok) return last;
    await new Promise((resolve) => setTimeout(resolve, attempt * 3_000));
  }
  return last;
}

async function checkReady() {
  try {
    const { status, ok, body } = await getJson(`${serverUrl}/health/ready`);
    return { ok, status, release: body?.release, expectedRelease: args.release || undefined };
  } catch (error) {
    return { ok: false, status: `unreachable (${error.message})` };
  }
}

/** Chromium's own user agent with the smoke tag appended, so sites still see a real browser. */
async function taggedUserAgent(browser) {
  const probe = await browser.newPage();
  const ua = await probe.evaluate(() => navigator.userAgent);
  await probe.close();
  return `${ua} ${USER_AGENT_TAG}`;
}

async function checkPage(browser, userAgent, page) {
  const failures = [];
  const tab = await browser.newContext({ userAgent }).then((c) => c.newPage());

  tab.on('pageerror', (error) => failures.push(judgePageError(error)));
  tab.on('console', (msg) => {
    const failure = judgeConsole({ type: msg.type(), text: msg.text() });
    if (failure) failures.push(failure);
  });
  tab.on('response', (res) => {
    const failure = judgeResponse(
      { url: res.url(), status: res.status(), resourceType: res.request().resourceType() },
      { pageUrl: page.url, apiOrigin },
    );
    if (failure) failures.push(failure);
  });
  tab.on('requestfailed', (req) => {
    // A navigation away or an aborted poll is not a broken page.
    if (/ERR_ABORTED/.test(req.failure()?.errorText ?? '')) return;
    const failure = judgeResponse(
      { url: req.url(), status: 0, resourceType: req.resourceType() },
      { pageUrl: page.url, apiOrigin },
    );
    if (failure) failures.push(failure);
  });

  try {
    await tab.goto(page.url, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
    await tab.waitForTimeout(SETTLE_MS);
    const rendered = await tab.evaluate(() => (document.body?.innerText ?? '').trim().length > 0);
    if (!rendered) failures.push({ kind: 'blank', detail: 'the page rendered no text' });
  } catch (error) {
    failures.push({ kind: 'navigation', detail: String(error.message).split('\n')[0].slice(0, 300) });
  } finally {
    await tab.context().close();
  }
  return { ...page, failures };
}

const DOCUMENT_KINDS = new Set(['document', 'navigation']);
const RETRY_AFTER_MS = 10_000;

/**
 * A page whose document did not load gets one more try: a container nginx
 * still routes to while it restarts answers 502 for a few seconds. Only the
 * document is retried — a console error or an exception is never retried away.
 */
async function checkPageWithRetry(browser, userAgent, page) {
  const first = await checkPage(browser, userAgent, page);
  if (!first.failures.some((f) => DOCUMENT_KINDS.has(f.kind))) return first;
  await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
  const second = await checkPage(browser, userAgent, page);
  return { ...second, retried: true };
}

async function runPool(items, worker) {
  const results = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(lanes);
  return results;
}

async function main() {
  const ready = await checkReady();
  const catalogue = await getCatalogue();
  if (!catalogue.ok) {
    console.error(`runtime-smoke: ${serverUrl}/status/services answered ${catalogue.status}`);
    process.exitCode = 1;
    return;
  }
  const pages = pagesToCheck(catalogue.body?.groups, {
    restarted: parseServiceList(args.restarted),
    strict: args.strict,
  });
  console.log(`runtime-smoke: ${pages.length} pages on ${catalogue.body?.environment}, API ready=${ready.ok}`);

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  let results;
  try {
    const userAgent = await taggedUserAgent(browser);
    results = await runPool(pages, (page) => checkPageWithRetry(browser, userAgent, page));
  } finally {
    await browser.close();
  }

  const result = verdict(results, ready);
  console.log(result.summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, toMarkdown(result));
  if (args.out) writeFileSync(args.out, JSON.stringify(result, null, 2));
  process.exitCode = result.passed ? 0 : 1;
}

main().catch((error) => {
  console.error('runtime-smoke: the run itself failed', error);
  process.exitCode = 1;
});
