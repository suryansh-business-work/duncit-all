import {
  listDashboards,
  NOT_CONNECTED,
  probeSignoz,
  requireSignozConfig,
  signozConfig,
  signozSql,
  type SignozRow,
} from './signoz.client';
import { parseFilter, parseLogsInput, type SignozFilterInput, type SignozLogsInput } from './signoz.input';
import { logsSql, summarySql } from './signoz.sql';

/**
 * The SigNoz tools: read-only questions about the warnings and errors every
 * Duncit surface sends (server, mWeb, the apps, the portals, the websites).
 * The resolver checks who may ask; this file only reads SigNoz.
 */

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
/** Empty attributes come back as ''; the API says null instead. */
const orNull = (value: unknown): string | null => str(value) || null;
const num = (value: unknown): number => Number(value ?? 0) || 0;
const iso = (ms: unknown): string => new Date(num(ms)).toISOString();

function toLog(row: SignozRow) {
  const data = row.data && typeof row.data === 'object' ? (row.data as Record<string, unknown>) : {};
  return {
    time: iso(row.time_ms),
    level: str(row.level),
    environment: str(row.environment),
    app: orNull(row.app),
    portal: orNull(row.portal),
    platform: orNull(row.platform),
    os: orNull(row.os),
    page: orNull(row.page),
    component: orNull(row.component),
    message: str(row.message),
    error_name: orNull(row.error_name),
    error_stack: orNull(row.error_stack),
    url: orNull(row.url),
    user_id: orNull(row.user_id),
    app_version: orNull(row.app_version),
    service: orNull(row.service),
    data_json: Object.keys(data).length > 0 ? JSON.stringify(data) : null,
  };
}

const counts = (row: SignozRow) => ({ errors: num(row.errors), warnings: num(row.warnings) });

export const signozService = {
  /** Whether SigNoz is connected, never a thrown error: this is what a reader checks first. */
  async status() {
    const cfg = await signozConfig();
    if (!cfg) return { connected: false, url: null, version: null, dashboards: null, message: NOT_CONNECTED };
    try {
      return { connected: true, url: cfg.url, ...(await probeSignoz(cfg)), message: 'Connected' };
    } catch (err) {
      return { connected: false, url: cfg.url, version: null, dashboards: null, message: err instanceof Error ? err.message : String(err) };
    }
  },

  async logs(raw: SignozLogsInput | null | undefined) {
    const { filter, limit, offset } = parseLogsInput(raw);
    const cfg = await requireSignozConfig();
    const { logs } = await signozSql(cfg, { logs: logsSql(filter, limit, offset) }, filter.fromMs, filter.toMs);
    return {
      logs: logs.slice(0, limit).map(toLog),
      has_more: logs.length > limit,
      from: iso(filter.fromMs),
      to: iso(filter.toMs),
    };
  },

  async summary(raw: SignozFilterInput | null | undefined) {
    const filter = parseFilter(raw);
    const cfg = await requireSignozConfig();
    const rows = await signozSql(cfg, summarySql(filter), filter.fromMs, filter.toMs);
    const totals = rows.totals[0] ?? {};
    return {
      from: iso(filter.fromMs),
      to: iso(filter.toMs),
      ...counts(totals),
      people_affected: num(totals.people),
      by_surface: rows.surfaces.map((row) => ({ key: str(row.key), ...counts(row) })),
      by_environment: rows.environments.map((row) => ({ key: str(row.key), ...counts(row) })),
      top_messages: rows.messages.map((row) => ({ message: str(row.message), ...counts(row), last_seen: iso(row.last_seen_ms) })),
      by_location: rows.locations.map((row) => ({ page: orNull(row.page), component: orNull(row.component), ...counts(row) })),
    };
  },

  /** Every dashboard with its link, so an answer can send the reader to the chart. */
  async dashboards() {
    const cfg = await requireSignozConfig();
    return (await listDashboards(cfg)).map((dashboard) => ({
      id: dashboard.id,
      title: dashboard.data?.title ?? '',
      description: dashboard.data?.description ?? null,
      url: `${cfg.url}/dashboard/${dashboard.id}`,
    }));
  },
};
