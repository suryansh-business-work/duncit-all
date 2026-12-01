/** Run with `node --test scripts/lib/crm-parity.test.mjs`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calledFields, compare, operationsOf, rootFields } from './crm-parity.mjs';

const gql = (name, body) => `export const ${name} = gql\`${body}\`;\n`;

describe('rootFields', () => {
  it('reads names past aliases, comments, fragments and directives', () => {
    assert.deepEqual(rootFields('\n  # a note\n  name: venueLead\n  ...Extra @include\n  crmReminders\n'), [
      'venueLead',
      'crmReminders',
    ]);
  });
});

describe('operationsOf', () => {
  it('takes the first level only, without arguments or nested selections', () => {
    const source = gql('A', 'query A($id: ID!, $f: Filter) { venueLead(id: $id, f: { a: 1 }) { id name { x } } me { id } }');
    assert.deepEqual(operationsOf(source), [{ name: 'A', holder: 'A', fields: ['venueLead', 'me'] }]);
  });

  it('is not fooled by prose outside a template literal', () => {
    assert.deepEqual(operationsOf('/** refetch the query afterwards { const x = 1 } */'), []);
  });

  it('finds the const behind a typed helper call too', () => {
    const source = 'export const DocB = gql(`\n  mutation B { deleteLead(id: 1) }\n`);';
    assert.equal(operationsOf(source)[0].holder, 'DocB');
  });
});

describe('calledFields', () => {
  it('leaves out an operation nothing uses', () => {
    const files = [
      { path: 'a.ts', source: gql('USED', 'query U { crmLeads { id } }') + gql('DEAD', 'query D { crmOld { id } }') },
      { path: 'b.ts', source: 'useQuery(USED)' },
    ];
    assert.deepEqual([...calledFields(files)], [['crmLeads', 'a.ts']]);
  });
});

describe('compare', () => {
  const web = new Map([
    ['crmLeads', 'a'],
    ['crmExport', 'a'],
    ['crmDownload', 'a'],
  ]);
  const app = new Map([
    ['crmLeads', 'b'],
    ['logCall', 'b'],
    ['dial', 'b'],
  ]);

  it('lists each side’s gaps, without the explained ones', () => {
    const result = compare(web, app, { webOnly: { crmDownload: 'r' }, appOnly: { dial: 'r' } });
    assert.deepEqual(result.missingInApp, [['crmExport', 'a']]);
    assert.deepEqual(result.missingInWeb, [['logCall', 'b']]);
    assert.deepEqual(result.stale, []);
  });

  it('refuses an exception that no longer applies', () => {
    const result = compare(web, app, { webOnly: { crmLeads: 'r', gone: 'r' }, appOnly: { crmLeads: 'r', none: 'r' } });
    assert.deepEqual(result.stale, ['crmLeads', 'gone', 'crmLeads', 'none']);
  });
});
