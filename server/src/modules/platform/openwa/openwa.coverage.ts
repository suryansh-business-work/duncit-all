import { CAPABILITIES, engineRefuses, type Capability, type CapabilityAccess, type CapabilityEngines, type CapabilityStatus } from './capabilities/registry';
import { OpenWaLiveCheckModel, type OpenWaLiveCheckDoc } from './openwa.model';
import { executionsByOp, summarise, type Execution } from './openwa.coverage-stats';
import type { OpenWaSettings } from './openwa.settings';

/**
 * The coverage matrix: every gateway operation, what Duncit does with it (implemented as an openwa_*
 * tool, served by an older crm_wa_* tool, or excluded and why), whether it is switched on, whether an
 * engine Duncit runs can do it, its last real test against the live gateway and its last real run.
 *
 * The stages are kept apart on purpose: mapped (a tool runs it), discoverable (the tool is listed),
 * executable (switched on, and a connected account's engine can do it) and verified (a live check or
 * a real run answered OK). A mocked or simulated test never counts as verified.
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
  engines: CapabilityEngines;
  outward: boolean;
  reason: string | null;
  note: string;
  enabled: boolean;
  /** Some engine a connected account runs can do it; null when no engine is known (nothing answered). */
  engine_supported: boolean | null;
  /** Mapped, switched on and supported by a connected account's engine: it can run right now. */
  executable: boolean;
  /** A live check or a real run answered OK. */
  verified: boolean;
  test: LiveTest | null;
  last_ok_at: string | null;
  last_failed_at: string | null;
  last_failure: string | null;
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

const mapped = (status: CapabilityStatus): boolean => status === 'IMPLEMENTED' || status === 'EXISTING';

function supportedBy(capability: Capability, engines: readonly string[]): boolean | null {
  if (engines.length === 0) return null;
  return engines.some((engine) => !engineRefuses(capability, engine));
}

interface Inputs {
  settings: OpenWaSettings;
  engines: readonly string[];
  tests: Map<string, LiveTest>;
  runs: Map<string, Execution>;
}

function rowOf(capability: Capability, { settings, engines, tests, runs }: Inputs): CoverageRow {
  const enabled = capability.status !== 'EXCLUDED' && !settings.disabled_capabilities.includes(capability.op);
  const engineSupported = supportedBy(capability, engines);
  const test = tests.get(capability.op) ?? null;
  const run = runs.get(capability.op);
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
    enabled,
    engine_supported: engineSupported,
    executable: mapped(capability.status) && enabled && engineSupported === true,
    verified: (!!test && test.verification !== 'UNVERIFIED') || !!run?.last_ok_at,
    test,
    last_ok_at: run?.last_ok_at ?? null,
    last_failed_at: run?.last_failed_at ?? null,
    last_failure: run?.last_failure ?? null,
  };
}

/** Why a row still needs work; null when it does not. */
export function gapOf(row: CoverageRow): string | null {
  if (row.status === 'UNASSESSED') return 'Nobody has assessed this gateway operation yet.';
  if (row.status !== 'IMPLEMENTED') return null;
  if (!row.enabled) return 'Implemented, switched off in Settings.';
  if (row.engine_supported === false) return `Implemented, but no connected account runs an engine that can do it (${row.engines} only): link an account on that engine.`;
  if (row.verified) return null;
  if (row.test?.verification === 'UNVERIFIED') return `Last live test failed: ${row.test.message}`;
  if (row.last_failed_at) return `Its last run failed: ${row.last_failure ?? 'see the audit log'}`;
  return 'Implemented, not yet verified against the live gateway (no OK live check or run).';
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

export const countBy = <T>(rows: readonly T[], key: (row: T) => string): Count[] => {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return [...counts].map(([k, count]) => ({ key: k, count })).sort((a, b) => a.key.localeCompare(b.key));
};

/** The engines given as a list: one engine, several, or none known. */
const engineList = (engines: string | readonly string[] | null): string[] => {
  if (!engines) return [];
  return typeof engines === 'string' ? [engines] : [...new Set(engines)];
};

export async function coverage(settings: OpenWaSettings, engines: string | readonly string[] | null, filter: CoverageFilter = {}) {
  const [tests, runs] = await Promise.all([liveTests(), executionsByOp()]);
  const inputs: Inputs = { settings, engines: engineList(engines), tests, runs };
  const all = CAPABILITIES.map((capability) => rowOf(capability, inputs));
  const rows = all.filter((row) => matches(row, filter));
  const implemented = all.filter((row) => row.status === 'IMPLEMENTED');
  return {
    total: all.length,
    by_status: countBy(all, (row) => row.status),
    by_access: countBy(all, (row) => row.access),
    by_area: countBy(all, (row) => row.area),
    by_reason: countBy(all, (row) => row.reason ?? 'NONE').filter((entry) => entry.key !== 'NONE'),
    tested: implemented.filter((row) => row.test).length,
    verified: implemented.filter((row) => row.verified).length,
    gaps: all.filter((row) => gapOf(row)).length,
    ...summarise(all, inputs.engines),
    rows: rows.map((row) => ({ ...row, gap: gapOf(row) })),
  };
}
