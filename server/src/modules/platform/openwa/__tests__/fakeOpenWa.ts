import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { waClientTimings } from '@modules/crm/whatsapp/whatsapp.client';
import { forgetEngine } from '../openwa.engine';
import { forgetEventAccounts } from '../openwa.events';

/**
 * A stand-in for the OpenWA gateway for the capability runner, history, webhooks and diagnostics:
 * every `fetch` is routed by method and path (under `/api`, decoded), recorded, and answered with
 * whatever the test put on that route — JSON, text, a file, a refusal, or a network failure.
 * Nothing leaves the machine.
 */

export interface FakeAnswer {
  status?: number;
  /** A JSON body (the default content type). */
  json?: unknown;
  /** A text body, sent as text/plain unless `contentType` says otherwise. */
  text?: string;
  /** A binary body of this many bytes. */
  bytes?: number;
  contentType?: string;
  /** Throw like fetch does when the gateway cannot be reached. */
  networkError?: boolean;
  /** Throw this instead (an error with no words, a programming error). */
  throws?: Error;
}

export interface FakeCall {
  method: string;
  /** Which gateway was called, e.g. `http://baileys.test`. */
  origin: string;
  /** Decoded path under `/api`, without the query. */
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown> | null;
  key: string | null;
}

type Answerer = FakeAnswer | ((call: FakeCall) => FakeAnswer);

interface Route {
  method: string;
  path: string | RegExp;
  answer: Answerer;
}

export interface FakeOpenWa {
  calls: FakeCall[];
  /** Answer this route (exact path or a pattern) from now on; a later route wins over an earlier one. */
  on(method: string, path: string | RegExp, answer: Answerer): void;
  /** Every call throws a network error while true. */
  down: boolean;
  /** The calls to one route, by method and a part of the path. */
  callsTo(method: string, part: string): FakeCall[];
}

const realFetch = global.fetch;

function respond(answer: FakeAnswer): Response {
  const status = answer.status ?? 200;
  if (answer.bytes !== undefined) {
    const headers: Record<string, string> = answer.contentType ? { 'content-type': answer.contentType } : {};
    return new Response(new Uint8Array(answer.bytes), { status, headers });
  }
  if (answer.text !== undefined) {
    return new Response(answer.text, { status, headers: { 'content-type': answer.contentType ?? 'text/plain' } });
  }
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(answer.json ?? {}), { status, headers: { 'content-type': answer.contentType ?? 'application/json' } });
}

const matches = (route: Route, call: FakeCall): boolean =>
  route.method === call.method && (typeof route.path === 'string' ? route.path === call.path : route.path.test(call.path));

/** Route `fetch` to a fake gateway. Accounts are linked with `linkOpenWaAccount`. */
export function startFakeOpenWa(): FakeOpenWa {
  Object.assign(waClientTimings, { listPageGapMs: 0, retryFallbackMs: 0 });
  forgetEngine();
  forgetEventAccounts();
  const routes: Route[] = [];
  const fake: FakeOpenWa = {
    calls: [],
    down: false,
    on(method, path, answer) {
      routes.unshift({ method, path, answer });
    },
    callsTo(method, part) {
      return fake.calls.filter((call) => call.method === method && call.path.includes(part));
    },
  };
  global.fetch = jest.fn(async (url: unknown, init?: { method?: string; body?: string; headers?: Record<string, string> }) => {
    const parsed = new URL(String(url));
    const call: FakeCall = {
      method: init?.method ?? 'GET',
      origin: parsed.origin,
      path: decodeURIComponent(parsed.pathname.replace(/^\/api/, '')),
      query: Object.fromEntries(parsed.searchParams.entries()),
      body: init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : null,
      key: init?.headers?.['X-API-Key'] ?? null,
    };
    fake.calls.push(call);
    const route = routes.find((r) => matches(r, call));
    const answer = typeof route?.answer === 'function' ? route.answer(call) : (route?.answer ?? { json: {} });
    if (answer.throws) throw answer.throws;
    if (fake.down || answer.networkError) throw new TypeError('fetch failed');
    return respond(answer);
  }) as typeof fetch;
  return fake;
}

export function stopFakeOpenWa(): void {
  global.fetch = realFetch;
  forgetEngine();
  forgetEventAccounts();
}

export interface AccountRow {
  key?: string;
  session_id?: string;
  status?: string;
  phone?: string | null;
  push_name?: string;
  connected_at?: Date;
  engine?: 'whatsapp-web.js' | 'baileys';
}

/**
 * Link one account. The first (`default`) row also carries the gateway's address and key, as
 * `gatewayClient()` reads them from it.
 */
export function linkOpenWaAccount(row: AccountRow = {}) {
  const key = row.key ?? 'default';
  return WaConnectionModel.create({
    key,
    session_id: row.session_id ?? 's1',
    status: row.status ?? 'CONNECTED',
    phone: row.phone === undefined ? '918791234693' : row.phone,
    push_name: row.push_name ?? '',
    connected_at: row.connected_at ?? new Date('2026-11-01T00:00:00Z'),
    ...(row.engine ? { engine: row.engine } : {}),
    ...(key === 'default' ? { base_url: 'https://wa.test', api_key: 'k' } : {}),
  });
}
