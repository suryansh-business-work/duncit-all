/**
 * The ClickHouse SQL behind the SigNoz MCP tools.
 *
 * Pure on purpose. The SQL reads the same attributes `observability/log.ts`
 * stamps on every record and the generated dashboards read
 * (scripts/lib/signoz-dashboards.mjs): app, portal, environment, page,
 * component, user.id, error.*, data.*. Text a person typed only ever reaches
 * the SQL through {@link sqlString}; numbers and level/environment literals
 * come from this file, never from the input.
 */

export const LOGS_TABLE = 'signoz_logs.distributed_logs_v2';

/** Server records sent by the console bridge carry no `app`, only the OTel service name. */
const SERVER_SERVICES = "('duncit-server', 'duncit-server-staging')";

/** SigNoz files logs in 30-minute buckets: a row's bucket starts up to this long before the row. */
const BUCKET_SECONDS = 1800;

const MESSAGE_CHARS = 500;
const STACK_CHARS = 4000;
const TOP_MESSAGE_CHARS = 160;

export type SignozLevel = 'ERROR' | 'WARN';
export type SignozEnvironment = 'production' | 'staging' | 'localhost';

export interface LogFilter {
  fromMs: number;
  toMs: number;
  surface?: string;
  level?: SignozLevel;
  environment?: SignozEnvironment;
  search?: string;
  page?: string;
  component?: string;
  userId?: string;
}

/** A ClickHouse string literal. `{` and `}` are escaped too: SigNoz runs the SQL through a Go template first. */
export function sqlString(value: string): string {
  const escaped = value
    .replaceAll('\\', '\\\\')
    .replaceAll("'", String.raw`\'`)
    .replaceAll('{', String.raw`\x7B`)
    .replaceAll('}', String.raw`\x7D`);
  return `'${escaped}'`;
}

/** Only ever called with the constant keys below. */
const attr = (key: string): string => `attributes_string['${key}']`;

/** environment attribute, else (console-bridged server logs) from the service name. */
const ENVIRONMENT = `multiIf(${attr('environment')} != '', ${attr('environment')}, resources_string['service.name'] = 'duncit-server-staging', 'staging', 'production')`;
/** The app, or the portal key for a portal's records. */
const SURFACE = `multiIf(${attr('app')} = 'portal', ${attr('portal')}, ${attr('app')} = '', 'server', ${attr('app')})`;
const MESSAGE = `if(${attr('error.message')} != '', ${attr('error.message')}, body)`;
const COUNTS = "toUInt64(countIf(severity_text = 'ERROR')) AS errors, toUInt64(countIf(severity_text = 'WARN')) AS warnings";
const TIME_MS = 'intDiv(timestamp, 1000000)';

/** An app name (server, mWeb, mobileApp, crmApp, website) or a portal key (crm, tech, …). */
function surfaceFilter(surface: string): string {
  const value = sqlString(surface);
  const parts = [`${attr('app')} = ${value}`, `(${attr('app')} = 'portal' AND ${attr('portal')} = ${value})`];
  if (surface === 'server') parts.push(`(${attr('app')} = '' AND resources_string['service.name'] IN ${SERVER_SERVICES})`);
  return `(${parts.join(' OR ')})`;
}

function searchFilter(search: string): string {
  const value = sqlString(search);
  return `(positionCaseInsensitiveUTF8(body, ${value}) > 0 OR positionCaseInsensitiveUTF8(${attr('error.message')}, ${value}) > 0)`;
}

/** The WHERE clause for one filter, time range first so ClickHouse can skip whole buckets. */
export function whereClause(filter: LogFilter): string {
  const fromSec = Math.floor(filter.fromMs / 1000);
  const toSec = Math.ceil(filter.toMs / 1000);
  const conditions = [
    `ts_bucket_start BETWEEN ${fromSec - BUCKET_SECONDS} AND ${toSec}`,
    `timestamp BETWEEN ${BigInt(filter.fromMs) * 1_000_000n} AND ${BigInt(filter.toMs) * 1_000_000n + 999_999n}`,
  ];
  if (filter.level) conditions.push(`severity_text = ${sqlString(filter.level)}`);
  if (filter.environment) conditions.push(`${ENVIRONMENT} = ${sqlString(filter.environment)}`);
  if (filter.surface) conditions.push(surfaceFilter(filter.surface));
  if (filter.search) conditions.push(searchFilter(filter.search));
  if (filter.page) conditions.push(`${attr('page')} = ${sqlString(filter.page)}`);
  if (filter.component) conditions.push(`${attr('component')} = ${sqlString(filter.component)}`);
  if (filter.userId) conditions.push(`${attr('user.id')} = ${sqlString(filter.userId)}`);
  return `WHERE ${conditions.join(' AND ')}`;
}

/** Newest first. Asks for one row more than `limit` so the caller can tell whether more exist. */
export function logsSql(filter: LogFilter, limit: number, offset: number): string {
  const columns = [
    `${TIME_MS} AS time_ms`,
    'severity_text AS level',
    `${ENVIRONMENT} AS environment`,
    `${attr('app')} AS app`,
    `${attr('portal')} AS portal`,
    `${attr('platform')} AS platform`,
    `${attr('os')} AS os`,
    `${attr('page')} AS page`,
    `${attr('component')} AS component`,
    `substring(${MESSAGE}, 1, ${MESSAGE_CHARS}) AS message`,
    `${attr('error.name')} AS error_name`,
    `substring(${attr('error.stack')}, 1, ${STACK_CHARS}) AS error_stack`,
    `${attr('url')} AS url`,
    `${attr('user.id')} AS user_id`,
    `${attr('client.app_version')} AS app_version`,
    "resources_string['service.name'] AS service",
    "mapFilter((k, v) -> startsWith(k, 'data.'), attributes_string) AS data",
  ];
  return `SELECT ${columns.join(', ')} FROM ${LOGS_TABLE} ${whereClause(filter)} ORDER BY timestamp DESC LIMIT ${limit + 1} OFFSET ${offset}`;
}

/** The summary's five queries, sent together in one request. */
export function summarySql(filter: LogFilter): Record<'totals' | 'surfaces' | 'environments' | 'messages' | 'locations', string> {
  const from = `FROM ${LOGS_TABLE} ${whereClause(filter)}`;
  const people = `toUInt64(uniqExactIf(${attr('user.id')}, ${attr('user.id')} != '')) AS people`;
  return {
    totals: `SELECT ${COUNTS}, ${people} ${from}`,
    surfaces: `SELECT ${SURFACE} AS key, ${COUNTS} ${from} GROUP BY key ORDER BY errors DESC, warnings DESC LIMIT 50`,
    environments: `SELECT ${ENVIRONMENT} AS key, ${COUNTS} ${from} GROUP BY key ORDER BY errors DESC, warnings DESC`,
    messages: `SELECT substring(${MESSAGE}, 1, ${TOP_MESSAGE_CHARS}) AS message, ${COUNTS}, max(${TIME_MS}) AS last_seen_ms ${from} GROUP BY message ORDER BY errors DESC, warnings DESC LIMIT 25`,
    locations: `SELECT ${attr('page')} AS page, ${attr('component')} AS component, ${COUNTS} ${from} GROUP BY page, component ORDER BY errors DESC, warnings DESC LIMIT 25`,
  };
}
