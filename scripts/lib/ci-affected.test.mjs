/** Run with `node --test scripts/lib/ci-affected.test.mjs`. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { splitFilters } from '../ci-affected.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../ci-affected.mjs', import.meta.url));

const cli = (cwd, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });

/** A committed repo: package `a` with three test files, `b` and `c` with one each; `c` depends on `a`. */
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'ci-affected-'));
  const put = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  put('pnpm-workspace.yaml', 'packages:\n  - packages/*\n');
  put('packages/a/package.json', JSON.stringify({ name: 'a' }));
  put('packages/b/package.json', JSON.stringify({ name: 'b' }));
  put('packages/c/package.json', JSON.stringify({ name: 'c', dependencies: { a: 'workspace:*' } }));
  for (const file of ['a/1.test.ts', 'a/2.test.ts', 'a/3.test.ts', 'b/1.test.ts', 'c/1.test.ts']) put(`packages/${file}`, '// test\n');
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init');
  git('add', '-A');
  git('-c', 'user.name=ci', '-c', 'user.email=ci@example.com', 'commit', '-m', 'fixture');
  return { root, put, commit: () => (git('add', '-A'), git('-c', 'user.name=ci', '-c', 'user.email=ci@example.com', 'commit', '-m', 'change')) };
}

describe('split', () => {
  it('gives every shared package of this repository to exactly one of the four CI parts', () => {
    const parts = [1, 2, 3, 4].map((i) => {
      const run = cli(REPO, 'split', `${i}/4`, './packages/**');
      assert.equal(run.status, 0, run.stderr);
      return run.stdout.split(' ');
    });
    const everything = readdirSync(path.join(REPO, 'packages'))
      .filter((name) => existsSync(path.join(REPO, 'packages', name, 'package.json')))
      .map((name) => `./packages/${name}`);
    assert.deepEqual(parts.flat().toSorted((a, b) => a.localeCompare(b)), everything.toSorted((a, b) => a.localeCompare(b)));
    assert.ok(parts.every((part) => part.length > 0));
  });

  it('balances the parts by test files', () => {
    const { root } = fixture();
    assert.equal(cli(root, 'split', '1/2', './packages/**').stdout, './packages/a');
    assert.equal(cli(root, 'split', '2/2', './packages/**').stdout, './packages/b ./packages/c');
  });

  it('takes the directories a shell expands the filter into, once each', () => {
    const { root } = fixture();
    const run = cli(root, 'split', '2/2', './packages/a', './packages/b', './packages/c', './packages/c');
    assert.equal(run.stdout, './packages/b ./packages/c');
  });

  it('refuses a part that would be empty, so pnpm never runs everything by accident', () => {
    const graph = new Map([['packages/regex', { deps: [] }]]);
    assert.equal(splitFilters('1/4', ['./packages/**'], graph), './packages/regex');
    for (const spec of ['0/4', '2/4', '5/4', 'four']) {
      assert.throws(() => splitFilters(spec, ['./packages/**'], graph), /no part/);
    }
    assert.throws(() => splitFilters('1/4', ['./portals/**'], graph), /of 0 workspace\(s\) under \.\/portals/);
    const run = cli(fixture().root, 'split', '9/9', './packages/**');
    assert.notEqual(run.status, 0);
    assert.equal(run.stdout, '');
  });
});

describe('hash', () => {
  it('reads both filter spellings alike and changes with a dependency of a member', () => {
    const { root, put, commit } = fixture();
    const before = cli(root, 'hash', './packages/c').stdout;
    assert.match(before, /^[0-9a-f]{32}$/);
    assert.equal(cli(root, 'hash', 'packages/c').stdout, before);
    put('packages/b/1.test.ts', '// changed\n');
    commit();
    assert.equal(cli(root, 'hash', './packages/c').stdout, before);
    put('packages/a/1.test.ts', '// changed\n');
    commit();
    assert.notEqual(cli(root, 'hash', './packages/c').stdout, before);
  });
});

describe('usage', () => {
  it('names every command', () => {
    const run = cli(REPO);
    assert.equal(run.status, 2);
    assert.match(run.stderr, /split <i\/n> <path>/);
  });
});
