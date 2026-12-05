/** Run with `node --test scripts/lib/openwa-engine-matrix.test.mjs`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { engineProblems, parseMatrix } from './openwa-engine-matrix.mjs';

const row = (method, wwjs, baileys) =>
  `  ${method}: {\n    wwjs: { status: '${wwjs}'${wwjs === 'supported' ? '' : ", rootCause: 'library-limitation'"} },\n    baileys: { status: '${baileys}' },\n    evidence: 'x',\n  },\n`;

const MATRIX = `export const CURATED_CAPABILITY_EXCEPTIONS = {\n${row('createGroup', 'not-available', 'supported')}${row('getLabels', 'supported', 'not-available')}${row('sendCatalog', 'not-available', 'not-available')}${row('archiveChat', 'supported', 'supported')}};\n`;

describe('parseMatrix', () => {
  it('maps each limited method to the engine that can run it, and skips methods both engines run', () => {
    assert.deepEqual(
      [...parseMatrix(MATRIX)],
      [
        ['createGroup', 'baileys'],
        ['getLabels', 'wwjs'],
        ['sendCatalog', 'none'],
      ]
    );
  });

  it('reads the vendored gateway matrix, where WhatsApp Web cannot create groups', () => {
    const limited = parseMatrix(readFileSync(new URL('../../portals/crm/open-wa-server/src/engine/engine-capability-matrix.ts', import.meta.url), 'utf8'));
    assert.equal(limited.get('createGroup'), 'baileys');
    assert.equal(limited.get('getChatHistory'), 'wwjs');
    assert.ok(limited.size >= 20, `expected the curated exceptions, got ${limited.size}`);
  });
});

describe('engineProblems', () => {
  const limited = parseMatrix(MATRIX);
  const agreeing = [
    { op: 'GroupController_create', engines: 'baileys', engine_method: 'createGroup' },
    { op: 'LabelController_findAll', engines: 'wwjs', engine_method: 'getLabels' },
    { op: 'SessionController_archiveChat', engines: 'both' },
  ];

  it('finds nothing when the registry agrees, and ignores a method no engine runs', () => {
    assert.deepEqual(engineProblems(agreeing, limited), []);
  });

  it('flags an entry whose engines disagree with the gateway', () => {
    const moved = [{ ...agreeing[0], engines: 'both' }, agreeing[1]];
    assert.deepEqual(engineProblems(moved, limited), ["GroupController_create: the gateway's engine matrix says createGroup runs on baileys, the registry says both"]);
  });

  it('flags a limited entry that names no engine method', () => {
    const unnamed = [agreeing[0], { op: 'LabelController_findAll', engines: 'wwjs' }];
    const problems = engineProblems(unnamed, limited);
    assert.ok(problems.includes('LabelController_findAll: limited to wwjs — name the engine method behind it (engine_method)'));
    assert.ok(problems.includes('getLabels: the gateway limits it to wwjs, but no registry entry names it (engine_method or engine_partial)'));
  });

  it('accepts a method named as part of an operation (engine_partial)', () => {
    const partial = [agreeing[0], { op: 'LabelController_update', engines: 'both', engine_partial: ['getLabels'] }];
    assert.deepEqual(engineProblems(partial, limited), []);
  });

  it('flags a method the gateway newly makes work on both engines', () => {
    assert.deepEqual(engineProblems(agreeing, new Map([['getLabels', 'wwjs']])), [
      "GroupController_create: the gateway's engine matrix says createGroup runs on both, the registry says baileys",
    ]);
  });
});
