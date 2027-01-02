/** Run with `node --test scripts/lib/ci-coverage-run.test.mjs` (needs bash). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../ci-coverage-run.sh', import.meta.url));

/**
 * Stands in for pnpm: answers `list` from FAKE_WORKSPACES, and for `test:coverage`
 * records its flags, writes a report and an lcov where it was told to, and
 * exits with the code EXIT_BY_SHARD names. With WAIT_FOR_PARTS it only passes
 * once that many parts are running at the same time.
 */
const FAKE_PNPM = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args[0] === 'list') { process.stdout.write(process.env.FAKE_WORKSPACES); process.exit(0); }
const ws = JSON.parse(process.env.FAKE_WORKSPACES).find((w) => w.name === args[1]);
const value = (flag) => args.find((a) => a.startsWith(flag + '='))?.slice(flag.length + 1);
const shard = value('--shard') ?? '';
const part = shard.split('/')[0];
fs.appendFileSync(process.env.CALLS, JSON.stringify({ name: ws.name, args }) + '\\n');
const covdir = path.join(ws.path, value('--coverageDirectory') ?? value('--coverage.reportsDirectory') ?? 'coverage');
fs.mkdirSync(covdir, { recursive: true });
fs.writeFileSync(path.join(covdir, 'lcov.info'), 'SF:src/x.ts\\nDA:1,1\\nend_of_record\\n');
const raw = value('--outputFile') ?? value('--outputFile.json');
if (raw) fs.writeFileSync(raw, JSON.stringify({ testResults: [] }));
const parts = Number(process.env.WAIT_FOR_PARTS || 0);
if (parts) {
  fs.writeFileSync(process.env.CALLS + '.started' + part, '');
  const deadline = Date.now() + 20000;
  const started = () => fs.readdirSync(path.dirname(process.env.CALLS)).filter((f) => f.includes('.started')).length;
  while (started() < parts) {
    if (Date.now() > deadline) { console.log('the parts did not run side by side'); process.exit(9); }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
}
const code = JSON.parse(process.env.EXIT_BY_SHARD || '{}')[shard] ?? 0;
if (code) console.log('\\u001b[31mFAIL\\u001b[39m src/broken.test.ts');
process.exit(code);
`;

function run({ workspaces, shard = '', env = {} }) {
  const root = mkdtempSync(path.join(tmpdir(), 'ci-coverage-'));
  const bin = path.join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'pnpm'), FAKE_PNPM);
  chmodSync(path.join(bin, 'pnpm'), 0o755);
  const listed = workspaces.map(({ name, script }) => {
    const dir = path.join(root, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, scripts: { 'test:coverage': script } }));
    return { name, path: dir };
  });
  const calls = path.join(root, 'calls.jsonl');
  const done = spawnSync('bash', [SCRIPT, 'group-1', './x'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      FAKE_WORKSPACES: JSON.stringify(listed),
      CALLS: calls,
      COVERAGE_SHARD: shard,
      COVERAGE_LOG_DIR: 'test-logs',
      COVERAGE_RESULTS_DIR: '',
      GITHUB_ACTIONS: '',
      ...env,
    },
  });
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const argsOf = () =>
    read('calls.jsonl')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line).args.join(' '));
  return { root, done, read, argsOf };
}

describe('ci-coverage-run.sh', () => {
  it('runs several jest parts at the same time, each with its own log, results and coverage', () => {
    const { done, read, argsOf } = run({
      workspaces: [{ name: 'server', script: 'jest --coverage' }],
      shard: '1/16 9/16',
      env: { WAIT_FOR_PARTS: '2', EXIT_BY_SHARD: JSON.stringify({ '9/16': 1 }) },
    });
    assert.equal(done.status, 0, done.stderr);
    const calls = argsOf().toSorted((a, b) => a.localeCompare(b));
    assert.equal(calls.length, 2);
    assert.match(calls[0], /--shard=1\/16 --coverageDirectory=coverage\/shard1/);
    assert.match(calls[1], /--shard=9\/16 --coverageDirectory=coverage\/shard9/);
    assert.match(done.stdout, /^ok {3}server \[1\/16\]$/m);
    assert.match(done.stdout, /coverage FAILED server \[9\/16\] \(exit 1\)/);
    assert.equal(read('test-logs/failed-workspaces.txt'), 'server [9/16](1)\n');
    assert.match(read('test-logs/server.shard9.log'), /^FAIL src\/broken\.test\.ts$/m);
    assert.doesNotMatch(read('test-logs/server.shard1.log'), /FAIL/);
    for (const part of [1, 9]) {
      const unit = JSON.parse(read(`test-logs/results/server.shard${part}.unit.json`));
      assert.equal(unit.shard, `${part}/16`);
      assert.equal(unit.has_results, true);
      assert.match(read(`test-logs/results/server.shard${part}.shard.info`), /SF:src\/x\.ts/);
    }
  });

  it('shards a vitest workspace with vitest flags', () => {
    const { argsOf, read } = run({
      workspaces: [{ name: 'marketing', script: 'vitest run --coverage' }],
      shard: '2/2',
      env: { GITHUB_ACTIONS: 'true' },
    });
    assert.match(argsOf()[0], /--reporter=github-actions/);
    assert.match(argsOf()[0], /--reporter=json .*--shard=2\/2 --coverage\.reportsDirectory=coverage\/shard2/);
    assert.equal(read('test-logs/failed-workspaces.txt'), '');
  });

  it('runs a whole workspace once, under its plain name, when no part is asked for', () => {
    const { argsOf, read, done } = run({
      workspaces: [
        { name: '@duncit/a', script: 'vitest run --coverage' },
        { name: 'b', script: 'jest --coverage' },
      ],
    });
    assert.equal(done.status, 0, done.stderr);
    assert.equal(argsOf().length, 2);
    assert.ok(argsOf().every((args) => !args.includes('--shard')));
    assert.match(done.stdout, /^ok {3}@duncit\/a$/m);
    assert.equal(read('test-logs/failed-workspaces.txt'), '');
    assert.equal(JSON.parse(read('test-logs/results/_duncit_a.unit.json')).shard, '');
  });

  it('runs a suite that cannot be split only once', () => {
    const { argsOf } = run({ workspaces: [{ name: 'plain', script: 'node --test' }], shard: '1/2 2/2' });
    assert.deepEqual(argsOf(), ['--filter plain --if-present test:coverage']);
  });

  it('records a failure when the filters match no workspace', () => {
    const { read, done } = run({ workspaces: [] });
    assert.equal(done.status, 0, done.stderr);
    assert.equal(read('test-logs/failed-workspaces.txt'), 'no workspace matched ./x\n');
  });
});
