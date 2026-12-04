import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { outboundFetch } from '@utils/outboundFetch';
import type { EnvConfigReader, EnvConnectionResult } from '@modules/platform/envEntry/envEntry.connection';

/**
 * Reading SigNoz from the server: the SigNoz MCP tools (logs_signoz_*) and
 * the connection test in Tech → Environment Variables → SigNoz.
 *
 * Every call carries the API key saved there (SigNoz → Settings → API Keys, the
 * Viewer role is enough: nothing here writes). The dashboard push script keeps
 * reading its own key from the shell.
 */

/** SigNoz gets no longer than this to answer one call. */
const TIMEOUT_MS = 20_000;

const WHERE = 'Tech → Environment Variables → SigNoz';

export interface SignozConfig {
  url: string;
  apiKey: string;
}

/** One row of a ClickHouse result, by column name. */
export type SignozRow = Record<string, unknown>;

interface ScalarResult {
  queryName: string;
  columns?: Array<{ name: string }> | null;
  data?: unknown[][] | null;
}

interface QueryRangeBody {
  data?: { data?: { results?: ScalarResult[] | null } };
}

const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The base URL without trailing slashes, so paths join cleanly. */
function baseUrl(raw: string): string {
  let url = raw.trim();
  while (url.endsWith('/')) url = url.slice(0, -1);
  return url;
}

/** The configured instance, or null when the URL or the key is missing. */
export async function signozConfig(): Promise<SignozConfig | null> {
  const [url, apiKey] = await Promise.all([getRuntimeEnvValue('SIGNOZ_URL'), getRuntimeEnvValue('SIGNOZ_API_KEY')]);
  const cfg = { url: baseUrl(url), apiKey: apiKey.trim() };
  return cfg.url && cfg.apiKey ? cfg : null;
}

export const NOT_CONNECTED = `SigNoz is not connected. Add its URL and an API key in ${WHERE}.`;

/** The configured instance, or a thrown error naming where to configure it. */
export async function requireSignozConfig(): Promise<SignozConfig> {
  const cfg = await signozConfig();
  if (!cfg) throw new GraphQLError(NOT_CONNECTED, { extensions: { code: 'BAD_REQUEST' } });
  return cfg;
}

/** What a refusal means, in words an operator can act on. */
function refusal(status: number, reason: string | null): string {
  if (status === 401) return `SigNoz refused the API key. Create a new one in SigNoz → Settings → API Keys and save it in ${WHERE}.`;
  if (status === 403) return 'The SigNoz API key may not read this. Give it at least the Viewer role.';
  return reason ? `SigNoz answered HTTP ${status}: ${reason}` : `SigNoz answered HTTP ${status}.`;
}

/** SigNoz's own reason, from the `{ error: { message } }` body it sends with a refusal. */
async function signozReason(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    return body.error?.message ?? null;
  } catch {
    // A proxy error page is HTML, not JSON; the status says enough.
    return null;
  }
}

/** One call on the SigNoz API. A refusal or a transport failure throws in plain words. */
export async function signozRequest<T>(cfg: SignozConfig, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await outboundFetch('SigNoz', `${cfg.url}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'SIGNOZ-API-KEY': cfg.apiKey, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new GraphQLError(`SigNoz could not be reached at ${cfg.url}: ${errText(err)}`, { extensions: { code: 'BAD_GATEWAY' } });
  }
  if (!res.ok) {
    throw new GraphQLError(refusal(res.status, await signozReason(res)), {
      extensions: { code: 'BAD_GATEWAY', signoz_status: res.status },
    });
  }
  return (await res.json()) as T;
}

/** Rows of a scalar result, each keyed by its column names. */
function rowsOf(result: ScalarResult | undefined): SignozRow[] {
  const names = (result?.columns ?? []).map((column) => column.name);
  return (result?.data ?? []).map((values) => Object.fromEntries(names.map((name, i) => [name, values[i]])));
}

/** Runs named ClickHouse queries in one request; answers each one's rows by name. */
export async function signozSql<K extends string>(
  cfg: SignozConfig,
  queries: Record<K, string>,
  fromMs: number,
  toMs: number,
): Promise<Record<K, SignozRow[]>> {
  const names = Object.keys(queries) as K[];
  const body = await signozRequest<QueryRangeBody>(cfg, '/api/v5/query_range', {
    schemaVersion: 'v1',
    start: fromMs,
    end: toMs,
    requestType: 'scalar',
    compositeQuery: {
      queries: names.map((name) => ({ type: 'clickhouse_sql', spec: { name, query: queries[name] } })),
    },
  });
  const results = body.data?.data?.results ?? [];
  return Object.fromEntries(names.map((name) => [name, rowsOf(results.find((r) => r.queryName === name))])) as Record<K, SignozRow[]>;
}

export interface SignozDashboardRow {
  id: string;
  data?: { title?: string; description?: string } | null;
}

interface SignozDashboardPage {
  data?: {
    dashboards?: { id: string; name?: string; spec?: { display?: { name?: string; description?: string } } }[] | null;
    total?: number;
  } | null;
}

/** SigNoz's largest page of the dashboard list. */
const DASHBOARD_PAGE = 200;

/** Every dashboard, read a page at a time from the v2 list: SigNoz 0.135 and later answer 501 on the v1 one. */
export async function listDashboards(cfg: SignozConfig): Promise<SignozDashboardRow[]> {
  const rows: SignozDashboardRow[] = [];
  for (;;) {
    const page = (await signozRequest<SignozDashboardPage>(cfg, `/api/v2/dashboards?limit=${DASHBOARD_PAGE}&offset=${rows.length}`)).data;
    const dashboards = page?.dashboards ?? [];
    for (const { id, name, spec } of dashboards) {
      rows.push({ id, data: { title: spec?.display?.name ?? name ?? '', description: spec?.display?.description } });
    }
    if (dashboards.length < DASHBOARD_PAGE || rows.length >= (page?.total ?? 0)) return rows;
  }
}

/** Reads the version, then the dashboards: the first proves the URL, the second the key. */
export async function probeSignoz(cfg: SignozConfig): Promise<{ version: string | null; dashboards: number }> {
  const { version } = await signozRequest<{ version?: string }>(cfg, '/api/v1/version');
  return { version: version ?? null, dashboards: (await listDashboards(cfg)).length };
}

/** The Test connection button. */
export async function signozConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const cfg = { url: baseUrl(str('url')), apiKey: str('api_key').trim() };
  if (!cfg.url || !cfg.apiKey) return { ok: false, message: 'The SigNoz URL and an API key are both required', details: [] };
  try {
    const { version, dashboards } = await probeSignoz(cfg);
    return {
      ok: true,
      message: `Connected to SigNoz ${version ?? ''}`.trim(),
      details: [`${dashboards} dashboard(s) in SigNoz.`],
    };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}
