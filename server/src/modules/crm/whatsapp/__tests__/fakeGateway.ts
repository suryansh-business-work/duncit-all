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
  /** What one session answers differently from the rest, by its gateway id. */
  bySession: Record<string, Partial<Pick<FakeGateway, 'groups' | 'contacts' | 'messages' | 'session' | 'failing' | 'history' | 'groupDetail'>>>;
  /** The sessions the gateway lists; a created one is added. */
  sessionList: { id: string; name: string }[];
  /** Answers of changing calls, by a part of their path, e.g. `{ '/logout': { status: 400, message: '…' } }`. */
  refusing: Record<string, { status: number; message: string }>;
  pairingCode: string | null;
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

/** The gateway as one session sees it. */
const ofSession = (gw: FakeGateway, path: string): FakeGateway => ({ ...gw, ...gw.bySession[/\/sessions\/([^/?]+)/.exec(path)?.[1] ?? ''] });

function answerChange(gw: FakeGateway, method: string, path: string, body: Record<string, unknown> | null): Response {
  const refused = Object.keys(gw.refusing).find((part) => `${method} ${path}`.includes(part));
  if (refused) return json(gw.refusing[refused].status, { message: gw.refusing[refused].message });
  if (path.endsWith('/pairing-code')) return json(201, { pairingCode: gw.pairingCode });
  if (path.endsWith('/api/sessions')) {
    const created = { id: `s${gw.sessionList.length + 1}`, name: String(body?.name) };
    gw.sessionList.push(created);
    return json(201, created);
  }
  return json(200, {});
}

function answerGet(all: FakeGateway, path: string): Response {
  const gw = ofSession(all, path);
  if (path.endsWith('/api/sessions')) return json(200, gw.sessionList);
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
    bySession: {},
    sessionList: [{ id: 's1', name: 'duncit-crm' }],
    refusing: {},
    pairingCode: 'ABCD1234',
    calls: [],
  };
  global.fetch = jest.fn(async (url: unknown, init?: { method?: string; body?: string }) => {
    const path = String(url);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body) : null;
    gw.calls.push({ method, path, body });
    if (method === 'POST' && path.includes('/messages/send-')) return answerSend(gw);
    return method === 'GET' ? answerGet(gw, path) : answerChange(gw, method, path, body);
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

/** Link one more connected account, whose gateway session is `sessionId`. */
export const linkAccount = (key: string, phone: string, sessionId: string) =>
  WaConnectionModel.create({ key, session_id: sessionId, status: 'CONNECTED', phone, connected_at: new Date('2026-11-05T00:00:00Z') });

export const sends = (gw: FakeGateway) => gw.calls.filter((call) => call.path.includes('/messages/send-'));
