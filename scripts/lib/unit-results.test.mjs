/** node --test scripts/lib/unit-results.test.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { mergedLcovSummary, mergeShards } from './unit-results.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unit-results-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const lcov = (name, lines) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, lines.join('\n'));
  return file;
};

const unit = (over = {}) => ({
  workspace: 'server',
  group: 'server-1',
  status: 'PASSED',
  has_results: true,
  error: '',
  exit_code: 0,
  duration_ms: 10,
  files: [{ path: 'a.test.ts', status: 'PASSED', duration_ms: 5, cases: [{ status: 'PASSED' }] }],
  ...over,
});

test('a line, branch or function is covered when any shard reached it', () => {
  const one = lcov('one.info', ['SF:src/a.ts', 'FNDA:1,f', 'FNDA:0,g', 'DA:1,3', 'DA:2,0', 'BRDA:1,0,0,1', 'BRDA:1,0,1,-', 'end_of_record']);
  const two = lcov('two.info', ['SF:src/a.ts', 'FNDA:0,f', 'FNDA:0,g', 'DA:1,0', 'DA:2,1', 'BRDA:1,0,0,0', 'BRDA:1,0,1,0', 'end_of_record']);
  assert.deepEqual(mergedLcovSummary([one, two]), {
    lines: { covered: 2, total: 2 },
    branches: { covered: 1, total: 2 },
    functions: { covered: 1, total: 2 },
    statements: { covered: 0, total: 0 },
  });
});

test('the same line number in two files is two lines', () => {
  const file = lcov('files.info', ['SF:src/a.ts', 'DA:1,1', 'end_of_record', 'SF:src/b.ts', 'DA:1,0', 'end_of_record']);
  assert.deepEqual(mergedLcovSummary([file]).lines, { covered: 1, total: 2 });
});

test('the shards of a workspace add up to one run', () => {
  const failing = { path: 'b.test.ts', status: 'FAILED', duration_ms: 7, cases: [{ status: 'FAILED' }, { status: 'SKIPPED' }] };
  const merged = mergeShards([unit(), unit({ status: 'FAILED', exit_code: 1, duration_ms: 30, files: [failing] })], []);
  assert.equal(merged.status, 'FAILED');
  assert.equal(merged.exit_code, 1);
  assert.equal(merged.duration_ms, 30);
  assert.deepEqual(merged.files.map((f) => f.path), ['a.test.ts', 'b.test.ts']);
  assert.deepEqual(
    [merged.counts.suites, merged.counts.tests, merged.counts.passed, merged.counts.failed, merged.counts.skipped],
    [2, 3, 1, 1, 1],
  );
  assert.equal(merged.coverage, null);
});

test('a shard that died does not hide behind the ones that passed', () => {
  const merged = mergeShards([unit(), unit({ status: 'ERROR', has_results: false, error: 'died', exit_code: 134, files: [] })], []);
  assert.equal(merged.status, 'ERROR');
  assert.equal(merged.has_results, false);
  assert.equal(merged.error, 'died');
  assert.equal(merged.exit_code, 134);
});

test('a workspace that ran whole is left as it was', () => {
  const whole = unit();
  assert.equal(mergeShards([whole], []), whole);
});
