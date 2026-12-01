import { GraphQLError } from 'graphql';
import { outboundFetch } from '@utils/outboundFetch';
import { parseServiceAccount, serviceAccountToken } from '@utils/googleServiceAccount';
import { errorReason } from '@modules/platform/analytics/appInsights/appInsights.http';

/**
 * Google Analytics over HTTP: which properties the service account can read
 * (Admin API) and what their reports say (Data API). Read-only, and PURE HTTP —
 * no database and no env lookup; the caller says whose key to use.
 *
 * A website only knows its measurement id (G-…), while every report is asked of
 * a numeric property, so the Admin API is what joins the two.
 */

const SERVICE = 'Google Analytics';
export const GA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const ADMIN_API = 'https://analyticsadmin.googleapis.com/v1beta';
const DATA_API = 'https://analyticsdata.googleapis.com/v1beta';
const TIMEOUT_MS = 20_000;
const PAGE_SIZE = '200';
/** The Data API takes at most five reports in one batch. */
const BATCH_LIMIT = 5;
const PROPERTY_NAME = /^properties\/\d+$/;

/** One website data stream of one property. */
export interface GaStream {
  /** `properties/123456789` */
  property: string;
  propertyName: string;
  measurementId: string;
}

/** Calendar days, inclusive, as the property's own time zone counts them. */
export interface GaRange {
  name: string;
  from: string;
  to: string;
}

export interface GaReport {
  ranges: readonly GaRange[];
  metrics: readonly string[];
  dimensions?: readonly string[];
  /** The metric the rows are ranked by, largest first. */
  orderBy?: string;
  limit?: number;
}

/** A row's dimension values (the range's name last, when a report has two) and its metric values. */
export interface GaRow {
  keys: string[];
  values: number[];
}

interface ApiRow {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}

interface ApiReport {
  rows?: ApiRow[];
}

/** One call, answered as JSON. A refusal becomes Google's own words, never anything we sent. */
async function call<T>(token: string, url: string, body?: object): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body) headers['Content-Type'] = 'application/json';
  const res = await outboundFetch(SERVICE, url, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = errorReason(data) || 'no reason given';
    throw new GraphQLError(`${SERVICE} refused the request (HTTP ${res.status}): ${reason}`, {
      extensions: { code: 'BAD_GATEWAY', service: SERVICE, status: res.status },
    });
  }
  return data as T;
}

type Paged<K extends string, T> = Partial<Record<K, T[]>> & { nextPageToken?: string };

/** Every item of a paged Admin API list. */
async function listAll<K extends string, T>(token: string, url: string, key: K): Promise<T[]> {
  const items: T[] = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({ pageSize: PAGE_SIZE });
    if (pageToken) query.set('pageToken', pageToken);
    const page = await call<Paged<K, T>>(token, `${url}?${query}`);
    items.push(...(page[key] ?? []));
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);
  return items;
}

interface PropertySummary {
  property?: string;
  displayName?: string;
}

async function streamsOf(token: string, summary: PropertySummary): Promise<GaStream[]> {
  const property = summary.property ?? '';
  if (!PROPERTY_NAME.test(property)) return [];
  const streams = await listAll<'dataStreams', { webStreamData?: { measurementId?: string } }>(
    token,
    `${ADMIN_API}/${property}/dataStreams`,
    'dataStreams'
  );
  return streams.flatMap((stream) => {
    const measurementId = stream.webStreamData?.measurementId;
    return measurementId ? [{ property, propertyName: summary.displayName ?? property, measurementId }] : [];
  });
}

/** Every website stream the service account can read, across its properties. */
export async function listWebStreams(token: string): Promise<GaStream[]> {
  const accounts = await listAll<'accountSummaries', { propertySummaries?: PropertySummary[] }>(
    token,
    `${ADMIN_API}/accountSummaries`,
    'accountSummaries'
  );
  const properties = accounts.flatMap((account) => account.propertySummaries ?? []);
  return (await Promise.all(properties.map((summary) => streamsOf(token, summary)))).flat();
}

const named = (names: readonly string[]) => names.map((name) => ({ name }));

function requestOf(report: GaReport) {
  return {
    dateRanges: report.ranges.map((range) => ({ startDate: range.from, endDate: range.to, name: range.name })),
    dimensions: named(report.dimensions ?? []),
    metrics: named(report.metrics),
    ...(report.orderBy ? { orderBys: [{ metric: { metricName: report.orderBy }, desc: true }] } : {}),
    ...(report.limit ? { limit: report.limit } : {}),
  };
}

const numberOf = (text: string | undefined): number => {
  const value = Number(text ?? 0);
  return Number.isFinite(value) ? value : 0;
};

const rowsOf = (report: ApiReport): GaRow[] =>
  (report.rows ?? []).map((row) => ({
    keys: (row.dimensionValues ?? []).map((dimension) => dimension.value ?? ''),
    values: (row.metricValues ?? []).map((metric) => numberOf(metric.value)),
  }));

/** The reports' rows, in the order asked, in as few calls as the API allows. */
export async function runReports(token: string, property: string, reports: readonly GaReport[]): Promise<GaRow[][]> {
  const batches: GaReport[][] = [];
  for (let at = 0; at < reports.length; at += BATCH_LIMIT) batches.push(reports.slice(at, at + BATCH_LIMIT));
  const answers = await Promise.all(
    batches.map((batch) =>
      call<{ reports?: ApiReport[] }>(token, `${DATA_API}/${property}:batchRunReports`, { requests: batch.map(requestOf) })
    )
  );
  return answers.flatMap((answer, index) => batches[index].map((_report, at) => rowsOf(answer.reports?.[at] ?? {})));
}

/** People on the website in the last 30 minutes, which is what Google calls "right now". */
export async function activeUsersNow(token: string, property: string): Promise<number> {
  const report = await call<ApiReport>(token, `${DATA_API}/${property}:runRealtimeReport`, { metrics: named(['activeUsers']) });
  return rowsOf(report)[0]?.values[0] ?? 0;
}

export interface GaProbe {
  email: string;
  streams: GaStream[];
}

/**
 * Tech's connection test: signs in, lists the website streams (Admin API) and
 * reads one number of the first of them (Data API), so a key whose project has
 * only one of the two APIs enabled does not pass.
 */
export async function probeGoogleAnalytics(json: string): Promise<GaProbe> {
  const account = parseServiceAccount(json);
  const token = await serviceAccountToken(account, GA_SCOPE);
  const streams = await listWebStreams(token);
  if (streams.length > 0) await activeUsersNow(token, streams[0].property);
  return { email: account.client_email, streams };
}
