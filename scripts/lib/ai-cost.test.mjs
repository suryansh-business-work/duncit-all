/**
 * Run with `node --test scripts/lib/ai-cost.test.mjs`.
 * Money maths is checked against figures worked out by hand from the rate card.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MARKER,
  addModels,
  attribute,
  buildWindows,
  collectMessages,
  costUsd,
  findRates,
  loadPricing,
  normalizeUsage,
  parseState,
  renderComment,
} from './ai-cost.mjs';

const pricing = loadPricing();

const row = (over = {}) =>
  JSON.stringify({
    type: 'assistant',
    timestamp: '2026-11-23T10:00:00.000Z',
    entrypoint: 'claude-vscode',
    version: '2.1.330',
    message: {
      id: 'msg_1',
      model: 'claude-sonnet-5-5',
      usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 30, cache_creation_input_tokens: 0 },
      ...over.message,
    },
    ...over.entry,
  });

describe('findRates', () => {
  it('prefers the longest matching model id', () => {
    assert.equal(findRates('claude-opus-5-5', pricing).label, 'Claude Opus 5.5');
    assert.equal(findRates('claude-opus-5', pricing).label, 'Claude Opus 5');
  });

  it('matches a dated snapshot of a known model', () => {
    assert.equal(findRates('claude-sonnet-5-5-20261101', pricing).label, 'Claude Sonnet 5.5');
  });

  it('returns null for a model without a rate card', () => {
    assert.equal(findRates('claude-unknown-9', pricing), null);
  });
});

describe('costUsd', () => {
  it('prices every token class at its own rate (Sonnet 5.5)', () => {
    const tokens = { input: 1000, output: 500, cacheRead: 10000, cacheWrite5m: 0, cacheWrite1h: 2000, fast: false };
    // 1000*$2 + 500*$10 + 10000*$0.10 + 2000*($2*2) per 1M = 0.002 + 0.005 + 0.001 + 0.008
    assert.ok(Math.abs(costUsd(tokens, 'claude-sonnet-5-5', pricing) - 0.016) < 1e-12);
  });

  it('bills a 5-minute cache write at 1.25x input', () => {
    const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 1_000_000, cacheWrite1h: 0, fast: false };
    assert.ok(Math.abs(costUsd(tokens, 'claude-opus-5-5', pricing) - 5) < 1e-9);
  });

  it('falls back to 0.1x input when a model lists no cache-read rate', () => {
    const tokens = { input: 0, output: 0, cacheRead: 1_000_000, cacheWrite5m: 0, cacheWrite1h: 0, fast: false };
    assert.ok(Math.abs(costUsd(tokens, 'claude-opus-4-8', pricing) - 0.5) < 1e-9);
  });

  it('doubles the price in fast mode', () => {
    const tokens = { input: 0, output: 1_000_000, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, fast: true };
    assert.ok(Math.abs(costUsd(tokens, 'claude-opus-5-5', pricing) - 40) < 1e-9);
  });

  it('applies the Haiku 5.5 long-prompt multiplier only above 100K prompt tokens', () => {
    const short = { input: 100_000, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, fast: false };
    const long = { ...short, input: 100_001 };
    assert.ok(Math.abs(costUsd(short, 'claude-haiku-5-5', pricing) - 0.01) < 1e-9);
    // 100,001 tokens * $0.10 per 1M, times the x5 long-prompt multiplier
    assert.ok(Math.abs(costUsd(long, 'claude-haiku-5-5', pricing) - 0.0500005) < 1e-9);
  });

  it('returns null, not zero, for an unpriced model', () => {
    const tokens = { input: 5, output: 5, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, fast: false };
    assert.equal(costUsd(tokens, 'claude-unknown-9', pricing), null);
  });
});

describe('normalizeUsage', () => {
  it('splits cache writes by TTL when the row carries the split', () => {
    const usage = { cache_creation_input_tokens: 70, cache_creation: { ephemeral_5m_input_tokens: 20, ephemeral_1h_input_tokens: 50 } };
    assert.deepEqual(
      { w5: normalizeUsage(usage).cacheWrite5m, w1: normalizeUsage(usage).cacheWrite1h },
      { w5: 20, w1: 50 },
    );
  });

  it('bills a write without a TTL split as 5-minute', () => {
    const tokens = normalizeUsage({ cache_creation_input_tokens: 70 });
    assert.equal(tokens.cacheWrite5m, 70);
    assert.equal(tokens.cacheWrite1h, 0);
  });

  it('treats missing or non-numeric counts as zero', () => {
    const tokens = normalizeUsage({ input_tokens: 'x', output_tokens: null });
    assert.deepEqual([tokens.input, tokens.output, tokens.cacheRead], [0, 0, 0]);
  });
});

describe('collectMessages', () => {
  it('counts a message written as several rows once', () => {
    const text = [row(), row({ entry: { timestamp: '2026-11-23T10:00:05.000Z' } }), row({ entry: { timestamp: '2026-11-23T10:00:09.000Z' } })].join('\n');
    const messages = collectMessages(text);
    assert.equal(messages.size, 1);
    const [only] = messages.values();
    assert.equal(only.tokens.output, 20);
    assert.equal(only.ts, Date.parse('2026-11-23T10:00:00.000Z'));
  });

  it('keeps the larger count when a later row of a message has more output', () => {
    const grown = row({ message: { usage: { input_tokens: 10, output_tokens: 99, cache_read_input_tokens: 30 } } });
    const [only] = collectMessages([row(), grown].join('\n')).values();
    assert.equal(only.tokens.output, 99);
  });

  it('merges the same message across two transcripts (a forked session)', () => {
    const into = collectMessages(row());
    collectMessages(row(), into);
    assert.equal(into.size, 1);
  });

  it('ignores user rows, synthetic models, rows without usage and a half-written last line', () => {
    const text = [
      JSON.stringify({ type: 'user', message: { usage: { input_tokens: 1 } } }),
      row({ message: { id: 'msg_syn', model: '<synthetic>' } }),
      JSON.stringify({ type: 'assistant', timestamp: '2026-11-23T10:00:00.000Z', message: { id: 'm', model: 'claude-sonnet-5-5' } }),
      '{"type":"assistant","message":{"usage":',
    ].join('\n');
    assert.equal(collectMessages(text).size, 0);
  });

  it('records the editor and Claude Code version of the row', () => {
    const [only] = collectMessages(row()).values();
    assert.equal(only.editor, 'claude-vscode');
    assert.equal(only.version, '2.1.330');
  });
});

describe('buildWindows + attribute', () => {
  const t = (iso) => Date.parse(iso);
  const commits = [
    { sha: 'aaa', committedMs: t('2026-11-23T10:00:00Z') },
    { sha: 'bbb', committedMs: t('2026-11-23T11:00:00Z') },
  ];
  const windows = buildWindows(commits, t('2026-11-23T09:00:00Z'));
  const record = (id, iso, output) => ({
    id,
    ts: t(iso),
    model: 'claude-sonnet-5-5',
    editor: 'claude-vscode',
    version: '2.1.330',
    tokens: { input: 0, output, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, fast: false },
  });

  it('gives each message to the commit whose window holds it', () => {
    const totals = attribute(
      [record('1', '2026-11-23T09:30:00Z', 100), record('2', '2026-11-23T10:30:00Z', 7)],
      windows,
      pricing,
    );
    assert.equal(totals.get('aaa').output, 100);
    assert.equal(totals.get('bbb').output, 7);
  });

  it('counts the instant of a commit in that commit and the parent instant in the parent', () => {
    const totals = attribute(
      [record('1', '2026-11-23T10:00:00.500Z', 5), record('2', '2026-11-23T09:00:00Z', 9)],
      windows,
      pricing,
    );
    assert.equal(totals.get('aaa').output, 5);
    assert.equal(totals.get('aaa').messages, 1); // the parent-second message is not counted
  });

  it('drops usage before the first window and after the last commit', () => {
    const totals = attribute(
      [record('1', '2026-11-23T08:00:00Z', 1), record('2', '2026-11-23T12:00:00Z', 1)],
      windows,
      pricing,
    );
    assert.equal(totals.get('aaa').messages + totals.get('bbb').messages, 0);
  });

  it('keeps windows disjoint when a commit is dated before its parent', () => {
    const out = buildWindows(
      [
        { sha: 'x', committedMs: t('2026-11-23T10:00:00Z') },
        { sha: 'y', committedMs: t('2026-11-23T09:00:00Z') },
      ],
      t('2026-11-23T08:00:00Z'),
    );
    assert.equal(out[1].startMs, out[0].endMs);
    assert.ok(out[1].endMs >= out[1].startMs);
  });

  it('reports an unpriced model instead of adding a made-up cost', () => {
    const odd = { ...record('1', '2026-11-23T09:30:00Z', 100), model: 'claude-unknown-9' };
    const totals = attribute([odd], windows, pricing).get('aaa');
    assert.equal(totals.costUsd, 0);
    assert.deepEqual([...totals.unpriced], ['claude-unknown-9']);
  });
});


describe('per-model totals', () => {
  const record = (model, tokens) => ({
    id: model,
    ts: Date.parse('2026-11-23T09:30:00Z'),
    model,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, fast: false, ...tokens },
  });
  const windows = buildWindows([{ sha: 'aaa', committedMs: Date.parse('2026-11-23T10:00:00Z') }], Date.parse('2026-11-23T09:00:00Z'));

  it('counts input per model as fresh + cache read + cache write, with its output and cost', () => {
    const tokens = { input: 1000, output: 500, cacheRead: 10000, cacheWrite1h: 2000 };
    const usage = attribute([record('claude-sonnet-5-5', tokens)], windows, pricing).get('aaa').models.get('claude-sonnet-5-5');
    assert.equal(usage.input, 13000);
    assert.equal(usage.output, 500);
    assert.ok(Math.abs(usage.usd - 0.016) < 1e-12);
    assert.equal(usage.unpriced, false);
  });

  it('marks an unpriced model on its own row', () => {
    const usage = attribute([record('claude-unknown-9', { output: 5 })], windows, pricing).get('aaa').models.get('claude-unknown-9');
    assert.deepEqual(usage, { input: 0, output: 5, usd: 0, unpriced: true });
  });

  it('addModels sums a Map into a plain object and keeps the unpriced flag', () => {
    const into = { m: { input: 1, output: 2, usd: 0.5, unpriced: false } };
    addModels(into, new Map([['m', { input: 10, output: 20, usd: 1, unpriced: true }], ['n', { input: 'x', output: 3 }]]));
    assert.deepEqual(into, { m: { input: 11, output: 22, usd: 1.5, unpriced: true }, n: { input: 0, output: 3, usd: 0, unpriced: false } });
  });
});

describe('parseState + renderComment', () => {
  const models = {
    'claude-sonnet-5-5': { input: 1000, output: 100, usd: 0.25, unpriced: false },
    'claude-sonnet-5-5-20261101': { input: 500, output: 50, usd: 0.5, unpriced: false },
    'claude-opus-5-5': { input: 2000, output: 300, usd: 3, unpriced: false },
  };
  const body = renderComment({ models, lastSha: 'abc1234567890', pricing });

  it('round-trips the last commit and the per-model usage, so the next run only adds new commits', () => {
    assert.ok(body.startsWith(`<!-- ${MARKER} `));
    assert.deepEqual(parseState(body), { lastSha: 'abc1234567890', models });
  });

  it('opens with one line of total input, output and every model used', () => {
    assert.ok(body.includes('**Input tokens:** 3,500 (3.5K) · **Output tokens:** 450 · **Models:** Claude Opus 5.5, Claude Sonnet 5.5'));
  });

  it('has one row per model (dated snapshots merged), costliest first, and a total row', () => {
    const rows = body.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('| Model'));
    assert.deepEqual(rows, [
      '| Claude Opus 5.5 | 2,000 (2K) | 300 | $3.00 |',
      '| Claude Sonnet 5.5 | 1,500 (1.5K) | 150 | $0.750 |',
      '| **Total** | **3,500 (3.5K)** | **450** | **$3.75** |',
    ]);
  });

  it('names an unpriced model and flags its cost and the total', () => {
    const odd = renderComment({ models: { 'claude-unknown-9': { input: 1, output: 1, usd: 0, unpriced: true } }, lastSha: 'abc', pricing });
    assert.ok(odd.includes('| claude-unknown-9 | 1 | 1 | $0.000 + unpriced |'));
    assert.ok(odd.includes('No rate card for claude-unknown-9'));
  });

  it('shows a dash for the models when nothing was recorded', () => {
    const empty = renderComment({ models: {}, lastSha: 'abc', pricing });
    assert.ok(empty.includes('**Models:** —'));
    assert.ok(empty.includes('| **Total** | **0** | **0** | **$0.000** |'));
  });

  it('returns null for no marker, the old per-commit marker, a hand-edited marker or one without lastSha', () => {
    assert.equal(parseState('unrelated comment'), null);
    assert.equal(parseState('<!-- duncit-ai-cost:v1 {"commits":{"abc":1}} -->'), null);
    assert.equal(parseState(`<!-- ${MARKER} {not json} -->`), null);
    assert.equal(parseState(`<!-- ${MARKER} {"models":{}} -->`), null);
    assert.equal(parseState(undefined), null);
  });
});

describe('readable token counts', () => {
  it('adds the short form in brackets from a thousand up, and leaves smaller counts plain', () => {
    const models = {
      'claude-opus-5-5': { input: 2_872_264_436, output: 6_803_315, usd: 1, unpriced: false },
      'claude-haiku-5-5': { input: 999, output: 0, usd: 0, unpriced: false },
    };
    const body = renderComment({ models, lastSha: 'abc', pricing });
    assert.ok(body.includes('| Claude Opus 5.5 | 2,872,264,436 (2.87B) | 6,803,315 (6.8M) | $1.00 |'));
    assert.ok(body.includes('| Claude Haiku 5.5 | 999 | 0 | $0.000 |'));
    assert.ok(body.includes('**Input tokens:** 2,872,265,435 (2.87B) · **Output tokens:** 6,803,315 (6.8M)'));
  });
});
