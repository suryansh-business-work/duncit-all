/** Run with `node --test scripts/lib/runtime-smoke.test.mjs`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  judgeConsole,
  judgePageError,
  judgeResponse,
  pagesToCheck,
  parseServiceList,
  toMarkdown,
  verdict,
} from './runtime-smoke.mjs';

const groups = [
  {
    title: 'Consoles',
    items: [
      { key: 'tech', name: 'Tech', url: 'https://staging.tech.duncit.com/' },
      { key: 'crm', name: 'CRM', url: 'https://staging.crm.duncit.com/' },
      { key: 'ecomm', name: 'Pet Store', url: 'https://staging.ecomm.duncit.com/' },
    ],
  },
  { title: 'Platform', items: [{ key: 'server', name: 'API', url: 'https://staging.server.duncit.com/' }] },
  { title: 'Websites', items: [{ key: 'duncit-com', name: 'duncit.com', url: 'https://staging.duncit.com/' }, { key: 'broken' }] },
];

describe('parseServiceList', () => {
  it('splits on spaces and commas and drops blanks', () => {
    assert.deepEqual(parseServiceList(' tech, crm  mweb,,'), ['tech', 'crm', 'mweb']);
  });

  it('is empty for nothing at all', () => {
    assert.deepEqual(parseServiceList(undefined), []);
  });
});

describe('pagesToCheck', () => {
  it('loads consoles and websites but never the Platform group or an entry without a url', () => {
    const keys = pagesToCheck(groups).map((p) => p.key);
    assert.deepEqual(keys, ['tech', 'crm', 'ecomm', 'duncit-com']);
  });

  it('marks only the restarted services critical, translating service names to status keys', () => {
    const pages = pagesToCheck(groups, { restarted: ['tech', 'ecomm-store', 'website'] });
    const critical = pages.filter((p) => p.critical).map((p) => p.key);
    assert.deepEqual(critical, ['tech', 'ecomm', 'duncit-com']);
  });

  it('makes every page critical when the API was restarted', () => {
    assert.ok(pagesToCheck(groups, { restarted: ['server'] }).every((p) => p.critical));
  });

  it('makes every page critical in strict mode (the promotion gate)', () => {
    assert.ok(pagesToCheck(groups, { strict: true }).every((p) => p.critical));
  });

  it('marks nothing critical when nothing was restarted', () => {
    assert.ok(pagesToCheck(groups).every((p) => !p.critical));
  });

  it('copes with a missing catalogue', () => {
    assert.deepEqual(pagesToCheck(undefined), []);
  });
});

describe('judgeConsole', () => {
  it('fails on an error the app logged itself', () => {
    assert.deepEqual(judgeConsole({ type: 'error', text: 'TypeError: x is undefined' }), {
      kind: 'console',
      detail: 'TypeError: x is undefined',
    });
  });

  it('leaves Chrome network lines to the response judge', () => {
    assert.equal(judgeConsole({ type: 'error', text: 'Failed to load resource: the server responded with a status of 401' }), null);
  });

  it('ignores warnings and info', () => {
    assert.equal(judgeConsole({ type: 'warning', text: 'deprecated' }), null);
  });

  it('clips a very long message', () => {
    const out = judgeConsole({ type: 'error', text: 'x'.repeat(1000) });
    assert.equal(out.detail.length, 300);
    assert.ok(out.detail.endsWith('…'));
  });
});

describe('judgeResponse', () => {
  const ctx = { pageUrl: 'https://staging.tech.duncit.com/', apiOrigin: 'https://staging.server.duncit.com' };

  it('fails an API 5xx and reports the path without the query', () => {
    const out = judgeResponse({ url: 'https://staging.server.duncit.com/graphql?token=abc', status: 502, resourceType: 'fetch' }, ctx);
    assert.deepEqual(out, { kind: 'api', detail: '502 /graphql' });
  });

  it('fails an API request that never got an answer', () => {
    assert.equal(judgeResponse({ url: 'https://staging.server.duncit.com/graphql', status: 0, resourceType: 'fetch' }, ctx).detail, 'no answer /graphql');
  });

  it('accepts an API 401 for a signed-out visit', () => {
    assert.equal(judgeResponse({ url: 'https://staging.server.duncit.com/graphql', status: 401, resourceType: 'fetch' }, ctx), null);
  });

  it('fails the page own script answering 404', () => {
    const out = judgeResponse({ url: 'https://staging.tech.duncit.com/assets/index-abc.js', status: 404, resourceType: 'script' }, ctx);
    assert.deepEqual(out, { kind: 'script', detail: '404 /assets/index-abc.js' });
  });

  it('fails the document itself answering 502', () => {
    assert.equal(judgeResponse({ url: 'https://staging.tech.duncit.com/', status: 502, resourceType: 'document' }, ctx).kind, 'document');
  });

  it('ignores a third-party script and an image from the page site', () => {
    assert.equal(judgeResponse({ url: 'https://cdn.example.com/a.js', status: 500, resourceType: 'script' }, ctx), null);
    assert.equal(judgeResponse({ url: 'https://staging.tech.duncit.com/a.png', status: 404, resourceType: 'image' }, ctx), null);
  });

  it('accepts a healthy own script', () => {
    assert.equal(judgeResponse({ url: 'https://staging.tech.duncit.com/a.js', status: 200, resourceType: 'script' }, ctx), null);
  });

  it('treats unparseable urls as not the same site and without an API origin as page traffic', () => {
    assert.equal(judgeResponse({ url: 'not a url', status: 500, resourceType: 'script' }, ctx), null);
    assert.equal(
      judgeResponse({ url: 'https://staging.tech.duncit.com/a.js', status: 500, resourceType: 'script' }, { pageUrl: ctx.pageUrl }).kind,
      'script',
    );
  });
});

describe('judgePageError', () => {
  it('describes an Error and a thrown string', () => {
    assert.deepEqual(judgePageError(new Error('boom')), { kind: 'pageerror', detail: 'boom' });
    assert.deepEqual(judgePageError('plain'), { kind: 'pageerror', detail: 'plain' });
  });
});

describe('verdict', () => {
  const ok = { key: 'crm', name: 'CRM', url: 'u', critical: true, failures: [] };
  const brokenCritical = { key: 'tech', name: 'Tech', url: 'u', critical: true, failures: [{ kind: 'pageerror', detail: 'boom' }] };
  const brokenOther = { key: 'ads', name: 'Ads', url: 'u', critical: false, failures: [{ kind: 'console', detail: 'x' }] };

  it('passes when nothing critical broke, keeping the rest as warnings', () => {
    const out = verdict([ok, brokenOther], { ok: true, status: 200 });
    assert.equal(out.passed, true);
    assert.equal(out.warnings.length, 1);
    assert.match(out.summary, /^PASSED: 2 pages, 0 critical, 1 warnings/);
    assert.match(out.summary, /warning ads: console x/);
  });

  it('fails on a critical page failure', () => {
    const out = verdict([ok, brokenCritical], { ok: true, status: 200 });
    assert.equal(out.passed, false);
    assert.match(out.summary, /critical tech: pageerror boom/);
  });

  it('fails when the API is not ready', () => {
    const out = verdict([ok], { ok: false, status: 503 });
    assert.equal(out.passed, false);
    assert.deepEqual(out.readyProblems, ['API readiness answered 503']);
  });

  it('fails when the API runs another release than the one just deployed', () => {
    const out = verdict([ok], { ok: true, status: 200, release: 'aaaaaaa', expectedRelease: 'bbbbbbb' });
    assert.equal(out.passed, false);
    assert.match(out.readyProblems[0], /runs release aaaaaaa, expected bbbbbbb/);
  });

  it('accepts the expected release and a run without a readiness probe', () => {
    assert.equal(verdict([ok], { ok: true, status: 200, release: 'abc1234', expectedRelease: 'abc1234' }).passed, true);
    assert.equal(verdict([ok], undefined).passed, true);
  });

  it('keeps the summary bounded', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ ...brokenCritical, key: `p${i}` }));
    assert.ok(verdict(many, { ok: true, status: 200 }).summary.length <= 1800);
  });
});

describe('toMarkdown', () => {
  it('lists every broken page in a table with pipes escaped', () => {
    const md = toMarkdown(
      verdict([{ key: 'tech', name: 'Tech', url: 'u', critical: true, failures: [{ kind: 'console', detail: 'a|b' }] }], {
        ok: false,
        status: 503,
      }),
    );
    assert.match(md, /Runtime smoke: FAILED/);
    assert.match(md, /- API readiness answered 503/);
    assert.match(md, /\| critical \| tech \| console: a\\\|b \|/);
  });

  it('says so when nothing broke', () => {
    assert.match(toMarkdown(verdict([], { ok: true, status: 200 })), /passed[\s\S]*No runtime errors\./);
  });
});
