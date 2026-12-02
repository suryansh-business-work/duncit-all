import { CAPABILITIES, engineRefuses, type Capability, type CapabilityAccess, type CapabilityStatus } from './capabilities/registry';
import { OpenWaLiveCheckModel, type OpenWaLiveCheckDoc } from './openwa.model';
import type { OpenWaSettings } from './openwa.settings';

/**
 * The coverage matrix: every gateway operation, what Duncit does with it (implemented as an openwa_*
 * tool, served by an older crm_wa_* tool, or excluded and why), whether it is switched on, whether the
 * engine the gateway runs can do it, and the last real test against the live gateway.
 */

export interface LiveTest {
  verification: string;
  checked_at: string;
  http_status: number | null;
  message: string;
}

export interface CoverageRow {
  op: string;
  method: string;
  path: string;
  area: string;
  access: CapabilityAccess;
  status: CapabilityStatus;
  tool: string | null;
  engines: string;
  outward: boolean;
  reason: string | null;
  note: string;
  enabled: boolean;
  /** null when the engine is not known (the gateway did not answer). */
  engine_supported: boolean | null;
  test: LiveTest | null;
}

export interface CoverageFilter {
  status?: CapabilityStatus | null;
  access?: CapabilityAccess | null;
  area?: string | null;
  search?: string | null;
  /** Only the rows still needing work: unassessed, switched off, unsupported here, or never tested. */
  gaps_only?: boolean | null;
}

export interface Count {
  key: string;
  count: number;
}

const toTest = (row: OpenWaLiveCheckDoc): LiveTest => ({
  verification: row.verification,
  checked_at: new Date(row.checked_at).toISOString(),
  http_status: row.http_status ?? null,
  message: row.message ?? '',
});

async function liveTests(): Promise<Map<string, LiveTest>> {
  const rows = await OpenWaLiveCheckModel.find().lean<OpenWaLiveCheckDoc[]>();
  return new Map(rows.map((row) => [row.op, toTest(row)]));
}

function rowOf(capability: Capability, settings: OpenWaSettings, engine: string | null, tests: Map<string, LiveTest>): CoverageRow {
  return {
    op: capability.op,
    method: capability.method,
    path: capability.path,
    area: capability.area,
    access: capability.access,
    status: capability.status,
    tool: capability.tool,
    engines: capability.engines,
    outward: capability.outward,
    reason: capability.reason,
    note: capability.note,
    enabled: capability.status !== 'EXCLUDED' && !settings.disabled_capabilities.includes(capability.op),
    engine_supported: engine ? !engineRefuses(capability, engine) : null,
    test: tests.get(capability.op) ?? null,
  };
}

/** Why a row still needs work; null when it does not. */
export function gapOf(row: CoverageRow): string | null {
  if (row.status === 'UNASSESSED') return 'Nobody has assessed this gateway operation yet.';
  if (row.status !== 'IMPLEMENTED') return null;
  if (!row.enabled) return 'Implemented, switched off in Settings.';
  if (row.engine_supported === false) return `Implemented, but the engine the gateway runs cannot do it (${row.engines} only).`;
  if (!row.test) return 'Implemented, not yet tested against the live gateway.';
  if (row.test.verification === 'UNVERIFIED') return `Last live test failed: ${row.test.message}`;
  return null;
}

function matches(row: CoverageRow, filter: CoverageFilter): boolean {
  if (filter.status && row.status !== filter.status) return false;
  if (filter.access && row.access !== filter.access) return false;
  if (filter.area && row.area !== filter.area) return false;
  if (filter.gaps_only && !gapOf(row)) return false;
  const term = filter.search?.trim().toLowerCase();
  if (!term) return true;
  return [row.op, row.path, row.tool ?? '', row.note].some((text) => text.toLowerCase().includes(term));
}

const countBy = (rows: CoverageRow[], key: (row: CoverageRow) => string): Count[] => {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return [...counts].map(([k, count]) => ({ key: k, count })).sort((a, b) => a.key.localeCompare(b.key));
};

export async function coverage(settings: OpenWaSettings, engine: string | null, filter: CoverageFilter = {}) {
  const tests = await liveTests();
  const all = CAPABILITIES.map((capability) => rowOf(capability, settings, engine, tests));
  const rows = all.filter((row) => matches(row, filter));
  const implemented = all.filter((row) => row.status === 'IMPLEMENTED');
  return {
    total: all.length,
    by_status: countBy(all, (row) => row.status),
    by_access: countBy(all, (row) => row.access),
    by_area: countBy(all, (row) => row.area),
    by_reason: countBy(all, (row) => row.reason ?? 'NONE').filter((entry) => entry.key !== 'NONE'),
    tested: implemented.filter((row) => row.test).length,
    verified: implemented.filter((row) => row.test && row.test.verification !== 'UNVERIFIED').length,
    gaps: all.filter((row) => gapOf(row)).length,
    rows: rows.map((row) => ({ ...row, gap: gapOf(row) })),
  };
}
