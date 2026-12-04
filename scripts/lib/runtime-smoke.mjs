/**
 * The judgement half of the post-deploy runtime smoke test
 * (scripts/runtime-smoke.mjs drives the browser; this file decides).
 *
 * Kept free of Playwright and I/O so every rule here is unit-tested
 * (runtime-smoke.test.mjs) and the runner stays a thin loop.
 *
 * What counts as a failure, on purpose and in one place:
 *   - an uncaught exception on the page (Playwright `pageerror`);
 *   - a `console.error` the app wrote itself;
 *   - the document, or a script / stylesheet from the page's own site, failing
 *     to load or answering >= 400;
 *   - any response from the API answering >= 500;
 *   - a page that renders nothing.
 * A 401 / 403 from the API is NOT a failure: the smoke test is anonymous, and a
 * console that asks who you are before showing the sign-in screen is working.
 * Nothing is silenced in the app to make this pass — the rules only decide
 * which signals a signed-out visit can honestly be blamed for.
 */

/**
 * deploy/redeploy.sh service name → the key /status/services lists it under,
 * where the two differ. Every other service uses the same word in both.
 */
export const STATUS_KEY_OF_SERVICE = Object.freeze({
  website: 'duncit-com',
  'website-app': 'website',
  'partners-website': 'partners',
  'ads-website': 'ads',
  'ecomm-store': 'ecomm',
});

/** Groups that hold pages a browser should load (Platform holds APIs and tools). */
const BROWSER_GROUPS = new Set(['Consoles', 'Websites']);

/** Restarting the API can break every page, so it puts every page in scope. */
const SERVICES_THAT_AFFECT_ALL = new Set(['server']);

const MAX_SUMMARY_CHARS = 1800;
const MAX_TEXT_CHARS = 300;

const clip = (text, max = MAX_TEXT_CHARS) => {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};

/** Parse a whitespace / comma separated service list. */
export function parseServiceList(raw) {
  return String(raw ?? '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * The pages to load, each marked critical or not.
 *
 * `strict` (the production promotion gate) makes every page critical. A
 * deploy makes only the pages it restarted critical — or every page, when the
 * API itself was restarted — so a page that was already broken before this
 * deploy is reported but never rolls back a service that did not touch it.
 */
export function pagesToCheck(groups, { restarted = [], strict = false } = {}) {
  const affectsAll = restarted.some((s) => SERVICES_THAT_AFFECT_ALL.has(s));
  const restartedKeys = new Set(restarted.map((s) => STATUS_KEY_OF_SERVICE[s] ?? s));
  const pages = [];
  for (const group of groups ?? []) {
    if (!BROWSER_GROUPS.has(group?.title)) continue;
    for (const item of group.items ?? []) {
      if (!item?.url || !item?.key) continue;
      pages.push({
        key: item.key,
        name: item.name ?? item.key,
        url: item.url,
        critical: strict || affectsAll || restartedKeys.has(item.key),
      });
    }
  }
  return pages;
}

const sameSite = (a, b) => {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
};

/** Chrome's own line for a failed request; the response itself is judged instead. */
const NETWORK_CONSOLE = /^Failed to load resource\b/i;

/**
 * One console message → a failure description, or null.
 * Only `error` messages count; network lines are judged by their response.
 */
export function judgeConsole({ type, text }) {
  if (type !== 'error') return null;
  if (NETWORK_CONSOLE.test(String(text ?? ''))) return null;
  return { kind: 'console', detail: clip(text) };
}

const OWN_ASSET_TYPES = new Set(['document', 'script', 'stylesheet']);

/**
 * One finished or failed request → a failure description, or null.
 * `status` is 0 for a request that never got an answer.
 */
export function judgeResponse({ url, status, resourceType }, { pageUrl, apiOrigin }) {
  const isApi = apiOrigin ? sameSite(url, apiOrigin) : false;
  if (isApi) {
    if (status >= 500 || status === 0) {
      return { kind: 'api', detail: clip(`${status || 'no answer'} ${pathOf(url)}`) };
    }
    return null;
  }
  if (!OWN_ASSET_TYPES.has(resourceType) || !sameSite(url, pageUrl)) return null;
  if (status === 0 || status >= 400) {
    return { kind: resourceType, detail: clip(`${status || 'no answer'} ${pathOf(url)}`) };
  }
  return null;
}

/** Path only: query strings can carry tokens. */
function pathOf(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return '[unparseable url]';
  }
}

/** An uncaught exception on the page. */
export function judgePageError(error) {
  const message = error?.message ?? String(error);
  return { kind: 'pageerror', detail: clip(message) };
}

/**
 * The verdict for the whole run.
 * `results`: [{ key, name, url, critical, failures: [{kind, detail}], error? }]
 * `ready`:   { ok, status, release, expectedRelease }
 */
export function verdict(results, ready) {
  const readyProblems = [];
  if (ready && !ready.ok) readyProblems.push(`API readiness answered ${ready.status}`);
  if (ready?.ok && ready.expectedRelease && ready.release !== ready.expectedRelease) {
    readyProblems.push(`API runs release ${ready.release}, expected ${ready.expectedRelease}`);
  }
  const broken = results.filter((r) => r.failures.length > 0);
  const critical = broken.filter((r) => r.critical);
  const warnings = broken.filter((r) => !r.critical);
  const passed = readyProblems.length === 0 && critical.length === 0;
  return {
    passed,
    checked: results.length,
    criticalFailures: critical,
    warnings,
    readyProblems,
    summary: summarize({ passed, results, critical, warnings, readyProblems }),
  };
}

function summarize({ passed, results, critical, warnings, readyProblems }) {
  const lines = [
    `${passed ? 'PASSED' : 'FAILED'}: ${results.length} pages, ${critical.length} critical, ${warnings.length} warnings`,
    ...readyProblems,
    ...critical.map((r) => `critical ${r.key}: ${r.failures.map((f) => `${f.kind} ${f.detail}`).join('; ')}`),
    ...warnings.map((r) => `warning ${r.key}: ${r.failures.map((f) => `${f.kind} ${f.detail}`).join('; ')}`),
  ];
  const text = lines.join('\n');
  return text.length > MAX_SUMMARY_CHARS ? `${text.slice(0, MAX_SUMMARY_CHARS - 1)}…` : text;
}

/** Markdown for the GitHub job summary. */
export function toMarkdown(result) {
  const head = result.passed ? '### Runtime smoke: passed' : '### Runtime smoke: FAILED';
  const rows = [...result.criticalFailures, ...result.warnings].map(
    (r) =>
      `| ${r.critical ? 'critical' : 'warning'} | ${r.key} | ${r.failures
        .map((f) => `${f.kind}: ${f.detail}`.replace(/\|/g, '\\|'))
        .join('<br>')} |`,
  );
  return [
    head,
    '',
    `${result.checked} pages loaded.`,
    ...result.readyProblems.map((p) => `- ${p}`),
    '',
    ...(rows.length ? ['| Severity | Page | What failed |', '| --- | --- | --- |', ...rows] : ['No runtime errors.']),
    '',
  ].join('\n');
}
