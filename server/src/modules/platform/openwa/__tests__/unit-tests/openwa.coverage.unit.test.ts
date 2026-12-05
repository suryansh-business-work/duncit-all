import { RUNNABLE, type Capability } from '../../capabilities/registry';
import { gapOf, type CoverageRow } from '../../openwa.coverage';
import { summarise } from '../../openwa.coverage-stats';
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
  executable: true,
  test: { verification: 'VERIFIED', checked_at: '2026-12-01T00:00:00.000Z', http_status: null, message: '' },
  verified: true,
  last_ok_at: null,
  last_failed_at: null,
  last_failure: null,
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
    expect(gapOf(row({ engine_supported: false }))).toBe('Implemented, but no connected account runs an engine that can do it (wwjs only): link an account on that engine.');
    expect(gapOf(row({ test: null, verified: false }))).toBe('Implemented, not yet verified against the live gateway (no OK live check or run).');
    expect(gapOf(row({ test: { verification: 'UNVERIFIED', checked_at: '', http_status: 503, message: 'down' }, verified: false }))).toBe('Last live test failed: down');
    expect(gapOf(row({ test: null, verified: false, last_failed_at: '2026-12-01T00:00:00.000Z', last_failure: 'Group not found' }))).toBe('Its last run failed: Group not found');
    expect(gapOf(row({ test: null, verified: false, last_failed_at: '2026-12-01T00:00:00.000Z' }))).toBe('Its last run failed: see the audit log');
  });

  it('is null for an implemented capability that works, whatever the engine is (unknown counts as fine)', () => {
    expect(gapOf(row({}))).toBeNull();
    expect(gapOf(row({ engine_supported: null, test: { verification: 'NO_DATA', checked_at: '', http_status: null, message: '' } }))).toBeNull();
    expect(gapOf(row({ test: null, last_ok_at: '2026-12-01T00:00:00.000Z' }))).toBeNull();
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

describe('summarise', () => {
  it('answers zero, never a division by zero, when there is nothing to count', () => {
    expect(summarise([], [])).toMatchObject({ engines: [], eligible: 0, mapped: 0, coverage_pct: 0, executable_pct: 0, verified_pct: 0, last_ok_at: null, last_failed_at: null, by_area_coverage: [] });
    expect(summarise([], []).by_engine).toEqual([
      { engine: 'whatsapp-web.js', connected: false, can_run: 0, only_here: 0, coverage_pct: 0 },
      { engine: 'baileys', connected: false, can_run: 0, only_here: 0, coverage_pct: 0 },
    ]);
  });

  it('gives an area whose every operation is excluded no coverage', () => {
    expect(summarise([row({ status: 'EXCLUDED', area: 'auth' })], ['baileys']).by_area_coverage).toEqual([{ area: 'auth', eligible: 0, mapped: 0, executable: 0, verified: 0, coverage_pct: 0 }]);
  });
});
