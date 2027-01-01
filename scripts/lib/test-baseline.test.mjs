/** Run with `node --test scripts/lib/test-baseline.test.mjs`. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../verify-test-baseline.mjs', import.meta.url));
const baseline = JSON.parse(readFileSync(new URL('../test-failure-baseline.json', import.meta.url), 'utf8'));

function logs(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ratchet-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

const ratchet = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
const died = JSON.stringify({ has_results: false, error: 'No results — the runner died (exit 134).' });

describe('a workspace that ran in parts', () => {
  it('fails on a new failing file in any part, named by the workspace', () => {
    const run = ratchet(logs({ 'zz-space.shard1.log': 'ok\n', 'zz-space.shard9.log': 'FAIL src/new.test.ts\n' }));
    assert.equal(run.status, 1);
    assert.match(run.stderr, /zz-space: src\/new\.test\.ts/);
  });

  it('passes when every part is clean', () => {
    const run = ratchet(logs({ 'zz-space.shard1.log': 'ok\n', 'zz-space.shard9.log': 'ok\n' }));
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /no new failures across 2 log\(s\)/);
  });

  it('reads the baseline entry of the workspace, and only once for all its parts', () => {
    const [label, [known]] = Object.entries(baseline)[0];
    const run = ratchet(logs({ [`${label}.shard1.log`]: `FAIL ${known}\n`, [`${label}.shard9.log`]: 'ok\n' }));
    assert.equal(run.status, 0, run.stderr);
    assert.doesNotMatch(run.stdout, new RegExp(`${label}: ${known.replaceAll('.', String.raw`\.`)}`));
  });

  it('fails when one part died before reporting', () => {
    const run = ratchet(
      logs({ 'zz-space.shard1.log': 'ok\n', 'zz-space.shard9.log': 'out of memory\n', 'results/zz-space.shard9.unit.json': died })
    );
    assert.equal(run.status, 1);
    assert.match(run.stderr, /zz-space: No results — the runner died/);
  });
});

describe('the other ways a log is named', () => {
  it('reads a single file given by path, and one given as label=path', () => {
    const dir = logs({ 'zz-one.log': 'FAIL src/a.test.ts\n' });
    assert.match(ratchet(path.join(dir, 'zz-one.log')).stderr, /zz-one: src\/a\.test\.ts/);
    assert.match(ratchet(`zz-app=${path.join(dir, 'zz-one.log')}`).stderr, /zz-app: src\/a\.test\.ts/);
  });

  it('fails when the inputs name nothing', () => {
    const run = ratchet(path.join(tmpdir(), 'no-such-ratchet-dir'));
    assert.equal(run.status, 1);
    assert.match(run.stderr, /no test logs found/);
  });
});
