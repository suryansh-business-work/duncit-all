import { RUNNABLE, type Capability } from '../../capabilities/registry';
import { gapOf, type CoverageRow } from '../../openwa.coverage';
import { PROBES, isProbe } from '../../openwa.live-checks';

/** What still needs work in the coverage matrix, and which reads a live check may try. */
const row = (over: Partial<CoverageRow>): CoverageRow => ({
  op: 'X_op',
  method: 'GET',
  path: '/x',
  area: 'x',
  access: 'READ',
  status: 'IMPLEMENTED',
  tool: 'openwa_x_op',
  engines: 'wwjs',
  outward: false,
  reason: null,
  note: 'X',
  enabled: true,
  engine_supported: true,
  test: { verification: 'VERIFIED', checked_at: '2026-12-01T00:00:00.000Z', http_status: null, message: '' },
  ...over,
});

describe('gapOf', () => {
  it('flags an operation nobody assessed', () => {
    expect(gapOf(row({ status: 'UNASSESSED' }))).toBe('Nobody has assessed this gateway operation yet.');
  });

  it('never flags what Duncit decided not to run here', () => {
    expect(gapOf(row({ status: 'EXCLUDED', enabled: false, test: null }))).toBeNull();
    expect(gapOf(row({ status: 'EXISTING', test: null }))).toBeNull();
  });

  it('flags an implemented capability switched off, unsupported on this engine, never tested, or failing', () => {
    expect(gapOf(row({ enabled: false }))).toBe('Implemented, switched off in Settings.');
    expect(gapOf(row({ engine_supported: false }))).toBe('Implemented, but the engine the gateway runs cannot do it (wwjs only).');
    expect(gapOf(row({ test: null }))).toBe('Implemented, not yet tested against the live gateway.');
    expect(gapOf(row({ test: { verification: 'UNVERIFIED', checked_at: '', http_status: 503, message: 'down' } }))).toBe('Last live test failed: down');
  });

  it('is null for an implemented capability that works, whatever the engine is (unknown counts as fine)', () => {
    expect(gapOf(row({}))).toBeNull();
    expect(gapOf(row({ engine_supported: null, test: { verification: 'NO_DATA', checked_at: '', http_status: null, message: '' } }))).toBeNull();
  });
});

describe('isProbe / PROBES', () => {
  const made = (over: Partial<Capability>): Capability => ({
    op: 'P_op',
    method: 'GET',
    path: '/sessions/{sessionId}/p',
    area: 'p',
    access: 'READ',
    status: 'IMPLEMENTED',
    tool: 'openwa_p_op',
    engines: 'both',
    outward: false,
    typed: false,
    reason: null,
    note: 'P',
    input: { path: ['sessionId'], query: { type: 'object', properties: { limit: { type: 'integer' } }, required: [] }, body: null, body_type: null },
    ...over,
  });

  it('tries a GET read that names no record and needs nothing beyond paging', () => {
    expect(isProbe(made({}))).toBe(true);
    expect(isProbe(made({ input: { path: [], query: null, body: null, body_type: null } }))).toBe(true);
    expect(isProbe(made({ input: { path: [], query: { type: 'object' }, body: null, body_type: null } }))).toBe(true);
  });

  it('never tries a write, a POST read, a read without input, one that names a record, or one with a required argument', () => {
    expect(isProbe(made({ access: 'WRITE' }))).toBe(false);
    expect(isProbe(made({ method: 'POST' }))).toBe(false);
    expect(isProbe(made({ input: undefined }))).toBe(false);
    expect(isProbe(made({ input: { path: ['sessionId', 'groupId'], query: null, body: null, body_type: null } }))).toBe(false);
    expect(isProbe(made({ input: { path: [], query: { type: 'object', required: ['q'] }, body: null, body_type: null } }))).toBe(false);
  });

  it('holds only runnable reads from the registry — never a send', () => {
    expect(PROBES.length).toBeGreaterThan(0);
    for (const probe of PROBES) {
      expect(RUNNABLE).toContain(probe);
      expect({ op: probe.op, access: probe.access, method: probe.method }).toEqual({ op: probe.op, access: 'READ', method: 'GET' });
    }
    expect(PROBES.map((p) => p.op)).toEqual(expect.arrayContaining(['SessionController_findAll', 'HealthController_check']));
    expect(PROBES.map((p) => p.op)).not.toContain('GroupController_findOne');
  });
});
