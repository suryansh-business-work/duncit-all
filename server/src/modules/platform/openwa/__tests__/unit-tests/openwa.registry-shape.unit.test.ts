/**
 * The registry's lookups on a registry made for the test: a capability with no tool name of its own is
 * still runnable by its operation id, and only implemented, untyped capabilities with an input run.
 */
jest.mock('../../capabilities/openwa-capabilities.json', () => ({
  assessed_version: '9.9.9',
  capabilities: [
    { op: 'A_noTool', method: 'GET', path: '/a', area: 'a', access: 'READ', status: 'IMPLEMENTED', tool: null, engines: 'both', outward: false, typed: false, reason: null, note: 'A', input: { path: [], query: null, body: null, body_type: null } },
    { op: 'B_noInput', method: 'GET', path: '/b', area: 'b', access: 'READ', status: 'IMPLEMENTED', tool: 'openwa_b_no_input', engines: 'both', outward: false, typed: false, reason: null, note: 'B' },
    { op: 'C_typed', method: 'GET', path: '/c', area: 'c', access: 'READ', status: 'IMPLEMENTED', tool: 'openwa_c_typed', engines: 'wwjs', outward: false, typed: true, reason: null, note: 'C', input: { path: [], query: null, body: null, body_type: null } },
  ],
}));

import { ASSESSED_VERSION, CAPABILITIES, RUNNABLE, runnableCapability } from '../../capabilities/registry';

describe('registry lookups', () => {
  it('reads the assessed version and every entry', () => {
    expect(ASSESSED_VERSION).toBe('9.9.9');
    expect(CAPABILITIES.map((c) => c.op)).toEqual(['A_noTool', 'B_noInput', 'C_typed']);
  });

  it('runs only implemented, untyped capabilities that have an input', () => {
    expect(RUNNABLE.map((c) => c.op)).toEqual(['A_noTool']);
    expect(runnableCapability('openwa_b_no_input')).toBeUndefined();
    expect(runnableCapability('C_typed')).toBeUndefined();
  });

  it('finds a capability without a tool name by its operation id, under both lookups', () => {
    expect(runnableCapability('A_noTool')?.op).toBe('A_noTool');
  });
});
