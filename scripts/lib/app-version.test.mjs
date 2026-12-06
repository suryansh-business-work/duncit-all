import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MAX_VERSION_CODE, bumpSemver, nextVersionCode, setLockfileVersion } from './app-version.mjs';

test('bumpSemver steps each part and resets the lower ones', () => {
  assert.equal(bumpSemver('1.87.1506', 'patch'), '1.87.1507');
  assert.equal(bumpSemver('1.87.1506', 'minor'), '1.88.0');
  assert.equal(bumpSemver('1.87.1506', 'major'), '2.0.0');
  assert.equal(bumpSemver('1.0.0', 'patch'), '1.0.1');
});

test('bumpSemver treats missing or non-numeric parts as 0', () => {
  assert.equal(bumpSemver('2', 'patch'), '2.0.1');
  assert.equal(bumpSemver('x.y.z', 'minor'), '0.1.0');
  assert.equal(bumpSemver(undefined, 'patch'), '0.0.1');
});

test('bumpSemver refuses a kind that is not major/minor/patch', () => {
  assert.throws(() => bumpSemver('1.0.0', 'skip'), /not major\/minor\/patch/);
});

test('nextVersionCode adds exactly 1', () => {
  assert.equal(nextVersionCode(41), 42);
  assert.equal(nextVersionCode('7'), 8);
});

test('nextVersionCode refuses a missing, zero, fractional or too-large code', () => {
  for (const bad of [undefined, 0, -3, 1.5, 'abc']) {
    assert.throws(() => nextVersionCode(bad), /positive integer/);
  }
  assert.equal(nextVersionCode(MAX_VERSION_CODE - 1), MAX_VERSION_CODE);
  assert.throws(() => nextVersionCode(MAX_VERSION_CODE), /exceeds Google Play/);
});

const lock = (eol, name = 'duncit-crm') =>
  [
    '{',
    `  "name": "${name}",`,
    '  "version": "1.0.0",',
    '  "lockfileVersion": 3,',
    '  "packages": {',
    '    "": {',
    `      "name": "${name}",`,
    '      "version": "1.0.0",',
    '    },',
    '    "node_modules/dep": {',
    '      "name": "dep",',
    '      "version": "1.0.0"',
    '    }',
    '  }',
    '}',
  ].join(eol);

test('setLockfileVersion rewrites only the root and packages[""] versions', () => {
  const out = setLockfileVersion(lock('\n'), 'duncit-crm', '1.0.1');
  assert.equal(out.match(/"version": "1\.0\.1"/g).length, 2);
  assert.match(out, /"name": "dep",\n {6}"version": "1\.0\.0"/);
});

test('setLockfileVersion keeps CRLF line endings', () => {
  const out = setLockfileVersion(lock('\r\n'), 'duncit-crm', '2.0.0');
  assert.equal(out, lock('\r\n').replaceAll('"version": "1.0.0",', '"version": "2.0.0",'));
});

test('setLockfileVersion treats regex characters in a scoped name literally', () => {
  const out = setLockfileVersion(lock('\n', '@duncit/app.x'), '@duncit/app.x', '3.1.0');
  assert.equal(out.match(/"version": "3\.1\.0"/g).length, 2);
  assert.equal(setLockfileVersion(lock('\n'), 'duncit.crm', '9.9.9'), lock('\n'));
});
