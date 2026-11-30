import { WaConnectionModel } from '../whatsapp.model';
import { MESSAGES_PAGE, waClientTimings } from '../whatsapp.client';
import { waExtractTimings, waResolveTimings } from '../whatsapp.extract';

/** A stand-in for the OpenWA gateway: each route answers what the test put there. */
export interface FakeGateway {
  groups: unknown[];
  contacts: unknown[];
  groupDetail: Record<string, unknown>;
  history: Record<string, unknown[]>;
  messages: unknown[];
  phones: Record<string, string | null>;
  onWhatsapp: Record<string, boolean>;
  picture: string | null;
  /** Thrown as the gateway's answer to a send, e.g. `{ status: 429, message: '…' }`. */
  sendError: { status: number; message: string } | null;
  session: Record<string, unknown>;
  media: { status: number; type: string; bytes: string };
  /** Routes that answer 500, by a part of their path. */
  failing: string[];
  calls: { method: string; path: string; body: Record<string, unknown> | null }[];
}

const realFetch = global.fetch;
let sentCount = 0;

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const last = (path: string, offset = 1): string => decodeURIComponent(path.split('?')[0].split('/').at(-offset) ?? '');

function answerSend(gw: FakeGateway): Response {
  if (gw.sendError) return json(gw.sendError.status, { message: gw.sendError.message });
  sentCount += 1;
  return json(201, { messageId: `true_out_${sentCount}`, timestamp: 1_790_000_000 });
}

function answerGet(gw: FakeGateway, path: string): Response {
  if (gw.failing.some((part) => path.includes(part))) return json(500, { message: 'boom' });
  if (path.includes('/groups?')) return json(200, gw.groups);
  if (path.includes('/contacts?')) return json(200, path.includes('offset=0') ? gw.contacts : []);
  if (/\/contacts\/check\//.test(path)) return json(200, { exists: gw.onWhatsapp[last(path)] ?? true });
  if (path.endsWith('/phone')) return json(200, { phone: gw.phones[last(path, 2)] ?? null });
  if (path.endsWith('/profile-picture')) return json(200, { url: gw.picture });
  if (path.includes('/history?')) return json(200, gw.history[last(path, 2)] ?? []);
  if (path.endsWith('/media')) return new Response(gw.media.bytes, { status: gw.media.status, headers: { 'content-type': gw.media.type } });
  if (path.includes('/messages?')) {
    const offset = Number(new URL(path).searchParams.get('offset'));
    return json(200, { messages: gw.messages.slice(offset, offset + MESSAGES_PAGE) });
  }
  if (/\/groups\/[^/?]+$/.test(path)) return json(200, gw.groupDetail[last(path)] ?? {});
  if (/\/sessions\/[^/]+$/.test(path)) return json(200, gw.session);
  return json(200, {});
}

/** Route `fetch` to a fake gateway, and store a connected session. */
export async function startFakeGateway(): Promise<FakeGateway> {
  Object.assign(waClientTimings, { listPageGapMs: 0, retryFallbackMs: 0 });
  Object.assign(waExtractTimings, { groupFetchMs: 0, historyMs: 0 });
  Object.assign(waResolveTimings, { gapMs: 0 });
  const gw: FakeGateway = {
    groups: [],
    contacts: [],
    groupDetail: {},
    history: {},
    messages: [],
    phones: {},
    onWhatsapp: {},
    picture: null,
    sendError: null,
    session: { status: 'ready', engineLoaded: true, phone: '918791234693' },
    media: { status: 200, type: 'image/jpeg', bytes: 'jpeg-bytes' },
    failing: [],
    calls: [],
  };
  global.fetch = jest.fn(async (url: unknown, init?: { method?: string; body?: string }) => {
    const path = String(url);
    const method = init?.method ?? 'GET';
    gw.calls.push({ method, path, body: init?.body ? JSON.parse(init.body) : null });
    return method === 'POST' && path.includes('/messages/send-') ? answerSend(gw) : answerGet(gw, path);
  }) as typeof fetch;
  await WaConnectionModel.create({
    key: 'default',
    base_url: 'https://wa.test',
    api_key: 'k',
    session_id: 's1',
    status: 'CONNECTED',
    phone: '918791234693',
    connected_at: new Date('2026-11-01T00:00:00Z'),
  });
  return gw;
}

export function stopFakeGateway(): void {
  global.fetch = realFetch;
}

export const sends = (gw: FakeGateway) => gw.calls.filter((call) => call.path.includes('/messages/send-'));
