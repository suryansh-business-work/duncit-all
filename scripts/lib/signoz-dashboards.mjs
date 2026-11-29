/**
 * One SigNoz dashboard per Duncit app and per portal, built from the surface
 * lists in `packages/logs/src/config.ts` (APPS, PORTALS) — the same lists every
 * log record is tagged from, so a console added there gets its dashboard on the
 * next `node scripts/generate-signoz-dashboards.mjs`.
 *
 * Every widget is plain ClickHouse SQL over `signoz_logs.distributed_logs_v2`,
 * scoped to one surface by the attributes `server/src/observability/log.ts`
 * stamps (`app`, `portal`, `environment`, `page`, `component`, `error.message`,
 * `client.app_version`, `session_id`, `user.id`). Only WARN and ERROR reach
 * SigNoz, so the widgets count those two.
 */

const LOGS_TABLE = 'signoz_logs.distributed_logs_v2';
const IN_RANGE = 'timestamp BETWEEN {{.start_timestamp_nano}} AND {{.end_timestamp_nano}}';
const SERVER_SERVICES = ['duncit-server', 'duncit-server-staging'];

const attr = (key) => `attributes_string['${key}']`;

/** environment attribute, else (console-bridged server logs) from service.name. */
const ENVIRONMENT = `multiIf(${attr('environment')} != '', ${attr('environment')}, resources_string['service.name'] = 'duncit-server-staging', 'staging', 'production')`;
const MESSAGE = `substring(if(${attr('error.message')} != '', ${attr('error.message')}, body), 1, 160)`;
const COUNTS = "countIf(severity_text = 'ERROR') AS errors, countIf(severity_text = 'WARN') AS warnings";

/** A surface name is only ever an identifier; anything else would be SQL. */
const SAFE_KEY = /^[A-Za-z][A-Za-z0-9-]*$/;

/** The quoted entries of `export const NAME = [ ... ] as const` in config.ts. */
export function readList(source, name) {
  const match = new RegExp(String.raw`export const ${name} = \[([\s\S]*?)\] as const`).exec(source);
  if (!match) throw new Error(`${name} not found in packages/logs/src/config.ts`);
  const body = match[1].replaceAll(/\/\/.*$/gm, '');
  return [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function assertKey(key) {
  if (!SAFE_KEY.test(key)) throw new Error(`Unsafe surface key: ${JSON.stringify(key)}`);
  return key;
}

/** The SQL predicate that keeps one surface's records. */
export function surfaceFilter(kind, key) {
  assertKey(key);
  if (kind === 'portal') return `${attr('app')} = 'portal' AND ${attr('portal')} = '${key}'`;
  if (key === 'server') {
    const services = SERVER_SERVICES.map((s) => `'${s}'`).join(', ');
    return `(${attr('app')} = 'server' OR (${attr('app')} = '' AND resources_string['service.name'] IN (${services})))`;
  }
  return `${attr('app')} = '${key}'`;
}

/** Every surface that gets a dashboard: apps first, then portals. */
export function listSurfaces(configSource) {
  const apps = readList(configSource, 'APPS').map((key) => ({ kind: 'app', key }));
  const portals = readList(configSource, 'PORTALS').map((key) => ({ kind: 'portal', key }));
  return [...apps, ...portals].map((s) => ({ ...s, filter: surfaceFilter(s.kind, s.key) }));
}

export function dashboardTitle({ kind, key }) {
  return kind === 'portal' ? `Duncit — Portal: ${key}` : `Duncit — App: ${key}`;
}

/** Repo-relative output path, e.g. signoz/dashboards/portals/crm.json. */
export function dashboardPath({ kind, key }) {
  return `signoz/dashboards/${kind === 'portal' ? 'portals' : 'apps'}/${key}.json`;
}

function widget(id, title, description, panelTypes, query) {
  return {
    id,
    title,
    description,
    panelTypes,
    nullZeroValues: 'zero',
    opacity: '1',
    isStacked: false,
    fillSpans: false,
    columnUnits: {},
    query: {
      queryType: 'clickhouse_sql',
      builder: { queryData: [], queryFormulas: [] },
      promql: [],
      id: `q-${id}`,
      clickhouse_sql: [{ name: 'A', legend: '', disabled: false, query }],
    },
  };
}

function widgets(filter, hasClient) {
  const where = (extra = '') => `WHERE ${filter} AND ${IN_RANGE}${extra}`;
  const list = [
    widget('errors', 'Errors', 'ERROR logs in the selected range.', 'value',
      `SELECT toFloat64(count()) AS value FROM ${LOGS_TABLE} ${where(" AND severity_text = 'ERROR'")}`),
    widget('warnings', 'Warnings', 'WARN logs in the selected range.', 'value',
      `SELECT toFloat64(count()) AS value FROM ${LOGS_TABLE} ${where(" AND severity_text = 'WARN'")}`),
    widget('people', 'Signed-in people affected', 'Distinct user ids on a warning or error (set by the server from the request token).', 'value',
      `SELECT toFloat64(uniqExactIf(${attr('user.id')}, ${attr('user.id')} != '')) AS value FROM ${LOGS_TABLE} ${where()}`),
    widget('over-time', 'Errors and warnings over time', 'Per 5 minutes, one line per environment and level.', 'graph',
      `SELECT toStartOfInterval(fromUnixTimestamp64Nano(timestamp), INTERVAL 5 MINUTE) AS ts, concat(${ENVIRONMENT}, ' ', lower(severity_text)) AS series, toFloat64(count()) AS value FROM ${LOGS_TABLE} ${where()} GROUP BY ts, series ORDER BY ts`),
    widget('by-environment', 'By environment and platform', 'production / staging / localhost, split by platform and device OS.', 'table',
      `SELECT ${ENVIRONMENT} AS environment, ${attr('platform')} AS platform, ${attr('os')} AS os, ${COUNTS} FROM ${LOGS_TABLE} ${where()} GROUP BY environment, platform, os ORDER BY errors DESC, warnings DESC`),
    widget('top-errors', 'Top messages', 'Most frequent error messages (log body when there is no error).', 'table',
      `SELECT ${MESSAGE} AS message, ${COUNTS}, max(fromUnixTimestamp64Nano(timestamp)) AS last_seen FROM ${LOGS_TABLE} ${where()} GROUP BY message ORDER BY errors DESC, warnings DESC LIMIT 25`),
    widget('by-location', 'By page and component', 'Where the warnings and errors come from.', 'table',
      `SELECT ${attr('page')} AS page, ${attr('component')} AS component, ${COUNTS} FROM ${LOGS_TABLE} ${where()} GROUP BY page, component ORDER BY errors DESC, warnings DESC LIMIT 25`),
    widget('recent', 'Latest errors', 'The 50 newest ERROR logs.', 'table',
      `SELECT fromUnixTimestamp64Nano(timestamp) AS time, ${ENVIRONMENT} AS environment, ${attr('page')} AS page, ${attr('component')} AS component, ${MESSAGE} AS message, ${attr('url')} AS url FROM ${LOGS_TABLE} ${where(" AND severity_text = 'ERROR'")} ORDER BY timestamp DESC LIMIT 50`),
  ];
  if (hasClient) {
    list.splice(5, 0, widget('by-version', 'By app version', 'Which shipped build the warnings and errors come from.', 'table',
      `SELECT ${attr('client.app_version')} AS app_version, ${attr('os')} AS os, ${COUNTS} FROM ${LOGS_TABLE} ${where()} GROUP BY app_version, os ORDER BY errors DESC, warnings DESC LIMIT 25`));
  }
  return list;
}

const LAYOUT = {
  errors: { x: 0, y: 0, w: 4, h: 3 },
  warnings: { x: 4, y: 0, w: 4, h: 3 },
  people: { x: 8, y: 0, w: 4, h: 3 },
  'over-time': { x: 0, y: 3, w: 12, h: 5 },
  'by-environment': { x: 0, y: 8, w: 6, h: 4 },
  'by-version': { x: 6, y: 8, w: 6, h: 4 },
  'top-errors': { x: 0, y: 12, w: 12, h: 6 },
  'by-location': { x: 0, y: 18, w: 12, h: 6 },
  recent: { x: 0, y: 24, w: 12, h: 8 },
};

/** The SigNoz dashboard JSON (import format, version v4) for one surface. */
export function buildDashboard(surface) {
  const hasClient = surface.key !== 'server';
  const list = widgets(surface.filter, hasClient);
  const layout = list.map((w) => ({ i: w.id, ...LAYOUT[w.id] }));
  if (!hasClient) layout.find((l) => l.i === 'by-environment').w = 12;
  return {
    title: dashboardTitle(surface),
    description: `Warnings and errors from the ${surface.key} ${surface.kind}. Generated by scripts/generate-signoz-dashboards.mjs — do not edit by hand.`,
    tags: ['duncit', surface.kind, surface.key],
    version: 'v4',
    variables: {},
    widgets: list,
    layout,
  };
}

/** Deterministic file text, so `--check` can compare byte for byte. */
export const serialize = (dashboard) => `${JSON.stringify(dashboard, null, 2)}\n`;

/** Upsert by title through the SigNoz dashboards API. Returns created/updated counts. */
export async function pushDashboards(dashboards, { baseUrl, apiKey, fetchImpl = fetch }) {
  const headers = { 'Content-Type': 'application/json', 'SIGNOZ-API-KEY': apiKey };
  const api = `${baseUrl.replace(/\/$/, '')}/api/v1/dashboards`;
  const call = async (url, init) => {
    const res = await fetchImpl(url, { headers, ...init });
    if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${url} → ${res.status} ${await res.text()}`);
    return res.json();
  };
  const existing = (await call(api)).data ?? [];
  const idByTitle = new Map(existing.map((d) => [d.data?.title, d.id ?? d.uuid]));
  const result = { created: 0, updated: 0 };
  for (const dashboard of dashboards) {
    const id = idByTitle.get(dashboard.title);
    const body = JSON.stringify(dashboard);
    if (id) {
      await call(`${api}/${id}`, { method: 'PUT', body });
      result.updated += 1;
    } else {
      await call(api, { method: 'POST', body });
      result.created += 1;
    }
  }
  return result;
}
