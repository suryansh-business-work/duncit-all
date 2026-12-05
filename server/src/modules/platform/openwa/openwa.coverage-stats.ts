import { engineRefuses } from './capabilities/registry';
import { OpenWaAuditModel } from './openwa.model';
import type { CoverageRow } from './openwa.coverage';

/**
 * The numbers on top of the coverage matrix: how much of what the gateway offers Duncit maps to a
 * tool, how much of that can run now, how much was verified live, by area and by engine, and when an
 * operation last ran OK or failed (from the OpenWA audit log, every real run through the runner).
 */

/** How far back the audit log is read for each operation's last run. */
export const EXECUTION_WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;
/** The engines Duncit can link accounts on, in the registry's names. */
const ENGINE_IDS = [
  { engine: 'whatsapp-web.js', short: 'wwjs' },
  { engine: 'baileys', short: 'baileys' },
] as const;

export interface Execution {
  last_ok_at: string | null;
  last_failed_at: string | null;
  last_failure: string | null;
}

interface ExecutionRow {
  _id: string;
  last_ok_at: Date | null;
  last_failed_at: Date | null;
  failures: { at: Date; code: string | null; http_status: number | null }[];
}

const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

function failureText(row: ExecutionRow): string | null {
  const last = row.failures.reduce<ExecutionRow['failures'][number] | null>((latest, entry) => (!latest || entry.at > latest.at ? entry : latest), null);
  if (!last) return null;
  return [last.code, last.http_status ? `HTTP ${last.http_status}` : null].filter(Boolean).join(' · ') || null;
}

/** Each operation's last OK run and last failed run (a refusal by Duncit is neither). */
export async function executionsByOp(now = new Date()): Promise<Map<string, Execution>> {
  const since = new Date(now.getTime() - EXECUTION_WINDOW_DAYS * DAY_MS);
  const rows = await OpenWaAuditModel.aggregate<ExecutionRow>([
    { $match: { at: { $gte: since }, outcome: { $in: ['OK', 'FAILED'] } } },
    {
      $group: {
        _id: '$op',
        last_ok_at: { $max: { $cond: [{ $eq: ['$outcome', 'OK'] }, '$at', null] } },
        last_failed_at: { $max: { $cond: [{ $eq: ['$outcome', 'FAILED'] }, '$at', null] } },
        failures: { $push: { $cond: [{ $eq: ['$outcome', 'FAILED'] }, { at: '$at', code: '$code', http_status: '$http_status' }, '$$REMOVE'] } },
      },
    },
  ]);
  return new Map(rows.map((row) => [row._id, { last_ok_at: iso(row.last_ok_at), last_failed_at: iso(row.last_failed_at), last_failure: failureText(row) }]));
}

const pct = (part: number, whole: number): number => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);
const isMapped = (row: CoverageRow): boolean => row.status === 'IMPLEMENTED' || row.status === 'EXISTING';
const isFailed = (row: CoverageRow): boolean => row.status === 'IMPLEMENTED' && !row.verified && (row.test?.verification === 'UNVERIFIED' || !!row.last_failed_at);
const latest = (values: (string | null)[]): string | null => values.filter((v): v is string => !!v).sort().at(-1) ?? null;

function byArea(rows: readonly CoverageRow[]) {
  const areas = [...new Set(rows.map((row) => row.area))].sort();
  return areas.map((area) => {
    const inArea = rows.filter((row) => row.area === area && row.status !== 'EXCLUDED');
    const mappedRows = inArea.filter(isMapped);
    return {
      area,
      eligible: inArea.length,
      mapped: mappedRows.length,
      executable: mappedRows.filter((row) => row.executable).length,
      verified: mappedRows.filter((row) => row.verified).length,
      coverage_pct: pct(mappedRows.length, inArea.length),
    };
  });
}

function byEngine(rows: readonly CoverageRow[], connected: readonly string[]) {
  const mappedRows = rows.filter(isMapped);
  return ENGINE_IDS.map(({ engine, short }) => {
    const canRun = mappedRows.filter((row) => !engineRefuses(row, engine));
    return {
      engine,
      connected: connected.includes(engine),
      can_run: canRun.length,
      only_here: mappedRows.filter((row) => row.engines === short).length,
      coverage_pct: pct(canRun.length, mappedRows.length),
    };
  });
}

export function summarise(rows: readonly CoverageRow[], engines: readonly string[]) {
  const eligible = rows.filter((row) => row.status !== 'EXCLUDED');
  const mappedRows = rows.filter(isMapped);
  const implemented = rows.filter((row) => row.status === 'IMPLEMENTED');
  const executable = mappedRows.filter((row) => row.executable).length;
  const verified = mappedRows.filter((row) => row.verified).length;
  const failed = implemented.filter(isFailed).length;
  return {
    engines: [...engines],
    eligible: eligible.length,
    mapped: mappedRows.length,
    missing: eligible.length - mappedRows.length,
    discoverable: mappedRows.filter((row) => !!row.tool).length,
    enabled: mappedRows.filter((row) => row.enabled).length,
    disabled: mappedRows.filter((row) => !row.enabled).length,
    executable,
    engine_unsupported: mappedRows.filter((row) => row.engine_supported === false).length,
    live_tested: implemented.filter((row) => row.test).length,
    failed,
    pending_verification: implemented.filter((row) => row.enabled && !row.verified && !isFailed(row)).length,
    excluded: rows.length - eligible.length,
    coverage_pct: pct(mappedRows.length, eligible.length),
    executable_pct: pct(executable, eligible.length),
    verified_pct: pct(verified, eligible.length),
    last_ok_at: latest(rows.map((row) => row.last_ok_at)),
    last_failed_at: latest(rows.map((row) => row.last_failed_at)),
    by_area_coverage: byArea(rows),
    by_engine: byEngine(rows, engines),
  };
}
