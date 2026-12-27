import { setTimeout as sleep } from 'node:timers/promises';
import { GraphQLError } from 'graphql';
import { apiKeyCandidates } from './whatsapp.keys';

/**
 * Thin REST client for the OpenWA gateway (portals/crm/open-wa-server). All calls
 * are authenticated with the gateway's `X-API-Key` and live under its `/api`
 * global prefix. Responses are returned raw (parsed JSON); the service layer
 * normalises them into our Mongo shapes.
 */
/** A session as the gateway returns it (`SessionResponseDto`). */
export interface GatewaySession {
  id?: string;
  name?: string;
  status?: string;
  phone?: string | null;
  /** The WhatsApp profile name. */
  pushName?: string | null;
  lastError?: string | null;
  restriction?: { kind?: string; code?: string } | null;
  /** Whether a gateway node runs an engine for the session right now. */
  engineLoaded?: boolean;
}

/** `GET /sessions/:id/qr` — a PNG data URL plus the lowercase session status. */
export interface GatewayQr {
  qrCode?: string | null;
  status?: string;
}

/** `POST /sessions/:id/pairing-code` — the code to type on the phone instead of scanning the QR. */
export interface GatewayPairingCode {
  pairingCode?: string | null;
}

/** `POST /auth/api-keys` — the plaintext key is returned once, as `apiKey`. */
export interface GatewayCreatedKey {
  apiKey?: string;
  api_key?: string;
  key?: string;
}

/** `GET /sessions/:id/groups/:groupId` — group info with its participants. */
export interface GatewayGroupDetail {
  participants?: unknown[];
  members?: unknown[];
}

/** What a send answers: the id WhatsApp gave the message. */
export interface GatewaySent {
  messageId?: string;
  id?: string;
  timestamp?: number;
}

/** One message as the gateway's live history returns it (the fields the CRM reads). */
export interface GatewayHistoryMessage {
  id?: string;
  from?: string;
  to?: string;
  chatId?: string;
  author?: string;
  body?: string;
  type?: string;
  /** Epoch seconds. */
  timestamp?: number;
  fromMe?: boolean;
  isGroup?: boolean;
  senderPhone?: string | null;
  contact?: { id?: string; number?: string; name?: string; pushName?: string } | null;
  media?: { mimetype?: string; filename?: string } | null;
}

/** One message as the gateway stored it (`GET /sessions/:id/messages`). */
export interface GatewayStoredMessage {
  waMessageId?: string;
  chatId?: string;
  chatName?: string | null;
  author?: string | null;
  from?: string;
  to?: string;
  body?: string;
  type?: string;
  direction?: 'incoming' | 'outgoing';
  /** Epoch seconds or milliseconds, as the gateway stored it. */
  timestamp?: number;
  status?: string;
  metadata?: { media?: { mimetype?: string; filename?: string } | null } | null;
}

/** A picture, video, audio or document to send; the gateway downloads `url`. */
export interface GatewayMediaInput {
  chatId: string;
  /** Only a file has one; the gateway refuses a file without it. */
  url: string | null;
  mimetype?: string;
  filename?: string;
  caption?: string;
}

/** One call the OpenWA capability runner makes: a registry path with its values already filled in. */
export interface GatewayCall {
  method: Method;
  /** Under `/api`, e.g. `/sessions/abc/chats`; built from a registry template, never from free text. */
  path: string;
  query?: Readonly<Record<string, string | number | boolean>>;
  body?: unknown;
}

/** What the gateway answered, refusals included: the runner turns the status into an evidence code. */
export interface GatewayAnswer {
  status: number;
  contentType: string;
  /** Parsed JSON, the text of a text answer, or null for an empty or binary one. */
  data: unknown;
  /** Bytes of a binary answer (a file); 0 for JSON and text. */
  byteLength: number;
  /** The gateway's own words when it refused. */
  error: string | null;
}

export interface WaClient {
  /** Any registry capability; answers refusals instead of throwing them (network failures still throw). */
  call(request: GatewayCall): Promise<GatewayAnswer>;
  createApiKey(name: string, role?: string): Promise<GatewayCreatedKey | null>;
  validateKey(): Promise<unknown>;
  listSessions(): Promise<unknown>;
  createSession(name: string): Promise<GatewaySession | null>;
  getSession(id: string): Promise<GatewaySession | null>;
  startSession(id: string): Promise<unknown>;
  stopSession(id: string): Promise<unknown>;
  /** Unlink the account: the phone stops listing this device and a fresh QR is needed. */
  logoutSession(id: string): Promise<unknown>;
  deleteSession(id: string): Promise<unknown>;
  getQr(id: string): Promise<GatewayQr | null>;
  requestPairingCode(id: string, phone: string): Promise<GatewayPairingCode | null>;
  listGroups(id: string): Promise<unknown[]>;
  getGroup(id: string, groupId: string): Promise<GatewayGroupDetail | null>;
  listContacts(id: string): Promise<unknown[]>;
  getContact(id: string, contactId: string): Promise<unknown>;
  /** Every group with the members WhatsApp Web already holds; sends nothing to WhatsApp. */
  listGroupsWithMembers(id: string): Promise<unknown[]>;
  /** The phone behind a privacy id, or null. */
  resolvePhone(id: string, contactId: string): Promise<string | null>;
  profilePicture(id: string, contactId: string): Promise<string | null>;
  /** Whether a number is on WhatsApp. Each call is a query about a third party: use it sparingly. */
  checkNumber(id: string, phone: string): Promise<boolean>;
  history(id: string, chatId: string, limit: number): Promise<GatewayHistoryMessage[]>;
  /** Stored messages newer than `since` (epoch ms), newest first; at most 100. */
  messagesSince(id: string, since: number, offset: number): Promise<GatewayStoredMessage[]>;
  messageMedia(id: string, chatId: string, messageId: string): Promise<{ mime_type: string; base64: string }>;
  sendText(id: string, chatId: string, text: string): Promise<GatewaySent | null>;
  sendMedia(id: string, kind: 'image' | 'video' | 'audio' | 'document', input: GatewayMediaInput): Promise<GatewaySent | null>;
  /** Group administration. Participants are WhatsApp ids (`<digits>@c.us`); each call acts on WhatsApp itself. */
  createGroup(id: string, name: string, participants: string[]): Promise<GatewayGroupDetail | null>;
  addParticipants(id: string, groupId: string, participants: string[]): Promise<unknown>;
  removeParticipants(id: string, groupId: string, participants: string[]): Promise<unknown>;
  promoteParticipants(id: string, groupId: string, participants: string[]): Promise<unknown>;
  demoteParticipants(id: string, groupId: string, participants: string[]): Promise<unknown>;
  setGroupSubject(id: string, groupId: string, subject: string): Promise<unknown>;
  setGroupDescription(id: string, groupId: string, description: string): Promise<unknown>;
  setGroupPicture(id: string, groupId: string, url: string): Promise<unknown>;
  groupInviteLink(id: string, groupId: string): Promise<GatewayInvite | null>;
  revokeGroupInvite(id: string, groupId: string): Promise<GatewayInvite | null>;
}

/** What the gateway answers for a group's invite. */
export interface GatewayInvite {
  inviteCode?: string;
  inviteLink?: string;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** The gateway pages group/contact lists at 1000 rows; keep reading until a short page. */
const LIST_PAGE_SIZE = 1000;
/** Upper bound on pages per list so a misbehaving gateway can't loop us forever. */
const LIST_MAX_PAGES = 50;
/** Stored messages read per call; the gateway's own ceiling. */
export const MESSAGES_PAGE = 100;
/** The largest received file handed to a browser. */
const MEDIA_MAX_BYTES = 16 * 1024 * 1024;
/** How many times one call is sent again after the gateway answers 429. */
const MAX_THROTTLE_RETRIES = 2;

/**
 * Pacing for the gateway's rate limit: 10 requests a second per client (its `short` tier). A list
 * walk sent its pages back to back, so on a 12,000-contact address book page 12 came back 429 and
 * the 11,000 contacts already read were thrown away. Pages are now spaced out and a 429 is retried
 * after the wait the gateway names. A wait longer than `retryMaxWaitMs` (the hourly tier) is not
 * slept through: the 429 error is returned. Mutable so tests can shorten it.
 */
export const waClientTimings = { listPageGapMs: 120, retryFallbackMs: 1_000, retryMaxWaitMs: 5_000 };

/**
 * The wait, in ms, a 429 asks for. The gateway's NestJS throttler names the header after the tier
 * that blocked (`Retry-After-short`, `Retry-After-long`), other servers send `Retry-After`; values are
 * seconds. The longest wins; null when no header carries a number.
 */
export function retryAfterMs(headers: Headers | undefined): number | null {
  const waits: number[] = [];
  headers?.forEach((value, name) => {
    const seconds = Number(value);
    if (name.toLowerCase().startsWith('retry-after') && value.trim() !== '' && seconds >= 0) {
      waits.push(seconds * 1000);
    }
  });
  return waits.length > 0 ? Math.max(...waits) : null;
}

/** Pull a human-readable message out of an OpenWA error body (NestJS shape
 * `{ message, error, statusCode }`; `message` may be a string or string[]).
 * Falls back to the raw text when the body isn't JSON. */
export function parseGatewayError(text: string): string {
  try {
    const parsed = JSON.parse(text) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) return parsed.message.join(', ');
    if (parsed.message) return String(parsed.message);
  } catch {
    /* not JSON — fall through to raw text */
  }
  return text.slice(0, 300);
}

/**
 * Client authenticated with an explicit, ordered key list. A `401` moves on to
 * the next key, so a stale generated key falls back to the master key.
 */
export function createWaClientWithKeys(baseUrl: string, keys: string[], internalUrl = process.env.OPENWA_INTERNAL_URL): WaClient {
  // Prefer the internal Docker-network URL (e.g. http://open-wa:2024) for
  // server→gateway calls: the public domain resolves to the host's own IP and
  // hairpin-NAT loopback from inside a container typically fails ("fetch
  // failed"). The stored/public `baseUrl` is kept only for display in the UI.
  // The Baileys gateway passes its own internal address (whatsapp.routing.ts).
  const internal = (internalUrl || '').trim();
  const effective = (internal || baseUrl || '').replace(/\/+$/, '');
  const root = `${effective}/api`;

  async function send(method: Method, path: string, key: string, body?: unknown) {
    return fetch(`${root}${path}`, {
      method,
      headers: { 'X-API-Key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  /** One send; a `401` moves on to the next key. */
  async function sendWithKeys(method: Method, path: string, body?: unknown) {
    let res = await send(method, path, keys[0], body);
    for (let i = 1; res.status === 401 && i < keys.length; i += 1) {
      res = await send(method, path, keys[i], body);
    }
    return res;
  }

  /**
   * One send; a `429` is sent again after the wait the gateway names, `retriesLeft` more times.
   * The throttler refuses before the handler runs, so sending the same call again is safe for every method.
   */
  async function sendThrottled(method: Method, path: string, body: unknown, retriesLeft: number): Promise<Response> {
    const res = await sendWithKeys(method, path, body);
    if (res.status !== 429 || retriesLeft === 0) return res;
    const wait = retryAfterMs(res.headers) ?? waClientTimings.retryFallbackMs;
    if (wait > waClientTimings.retryMaxWaitMs) return res;
    await sleep(wait);
    return sendThrottled(method, path, body, retriesLeft - 1);
  }

  /**
   * What a refused call says, as an error. A GraphQL error, so a resolver that lets it through answers
   * BAD_GATEWAY in the gateway's words instead of an internal server error.
   */
  async function refusal(method: Method, path: string, res: Response): Promise<GraphQLError> {
    const text = await res.text().catch(() => '');
    return new GraphQLError(`OpenWA ${method} ${path} failed (${res.status}): ${parseGatewayError(text)}`, { extensions: { code: 'BAD_GATEWAY' } });
  }

  /** Parsed JSON body; the gateway's response shapes are documented by the interfaces above. */
  async function req<T = unknown>(method: Method, path: string, body?: unknown): Promise<T | null> {
    if (!effective || keys.length === 0) {
      throw new Error('The WhatsApp gateway is not set up on this server. Ask the Tech team to check OpenWA.');
    }
    const res = await sendThrottled(method, path, body, MAX_THROTTLE_RETRIES);
    if (!res.ok) throw await refusal(method, path, res);
    if (res.status === 204) return null;
    return (await res.json().catch(() => null)) as T | null;
  }

  /** The bytes of a stored file, as base64; refused past the size a browser is handed. */
  async function reqMedia(path: string): Promise<{ mime_type: string; base64: string }> {
    const res = await sendThrottled('GET', path, undefined, MAX_THROTTLE_RETRIES);
    if (!res.ok) throw await refusal('GET', path, res);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MEDIA_MAX_BYTES) throw new Error('This file is too large to open here.');
    return { mime_type: res.headers.get('content-type') ?? 'application/octet-stream', base64: bytes.toString('base64') };
  }

  const chat = (chatId: string): string => encodeURIComponent(chatId);

  /** A registry call, its refusal answered rather than thrown, its body read by what it is. */
  async function call(request: GatewayCall): Promise<GatewayAnswer> {
    if (!effective || keys.length === 0) {
      throw new Error('The WhatsApp gateway is not set up on this server. Ask the Tech team to check OpenWA.');
    }
    const search = new URLSearchParams(Object.entries(request.query ?? {}).map(([name, value]) => [name, String(value)])).toString();
    const path = search ? `${request.path}?${search}` : request.path;
    const res = await sendThrottled(request.method, path, request.body, MAX_THROTTLE_RETRIES);
    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { status: res.status, contentType, data: null, byteLength: 0, error: parseGatewayError(text) || null };
    }
    if (res.status === 204) return { status: 204, contentType, data: null, byteLength: 0, error: null };
    if (contentType.includes('json')) return { status: res.status, contentType, data: await res.json().catch(() => null), byteLength: 0, error: null };
    if (contentType.startsWith('text/')) return { status: res.status, contentType, data: await res.text(), byteLength: 0, error: null };
    const bytes = await res.arrayBuffer();
    return { status: res.status, contentType, data: null, byteLength: bytes.byteLength, error: null };
  }

  async function listAll(path: string): Promise<unknown[]> {
    const rows: unknown[] = [];
    for (let page = 0; page < LIST_MAX_PAGES; page += 1) {
      // The gateway keeps the full list for 5 s after the first page, so the later pages are quick reads.
      if (page > 0) await sleep(waClientTimings.listPageGapMs);
      const res = await req('GET', `${path}?limit=${LIST_PAGE_SIZE}&offset=${page * LIST_PAGE_SIZE}`);
      const batch: unknown[] = Array.isArray(res) ? res : [];
      rows.push(...batch);
      if (batch.length < LIST_PAGE_SIZE) break;
    }
    return rows;
  }

  return {
    call,
    createApiKey: (name, role = 'admin') => req<GatewayCreatedKey>('POST', '/auth/api-keys', { name, role }),
    validateKey: () => req('POST', '/auth/validate'),
    listSessions: () => req('GET', '/sessions'),
    createSession: (name) => req<GatewaySession>('POST', '/sessions', { name }),
    getSession: (id) => req<GatewaySession>('GET', `/sessions/${id}`),
    startSession: (id) => req('POST', `/sessions/${id}/start`),
    stopSession: (id) => req('POST', `/sessions/${id}/stop`),
    logoutSession: (id) => req('POST', `/sessions/${id}/logout`),
    deleteSession: (id) => req('DELETE', `/sessions/${id}`),
    getQr: (id) => req<GatewayQr>('GET', `/sessions/${id}/qr`),
    requestPairingCode: (id, phone) => req<GatewayPairingCode>('POST', `/sessions/${id}/pairing-code`, { phoneNumber: phone }),
    listGroups: (id) => listAll(`/sessions/${id}/groups`),
    getGroup: (id, groupId) => req<GatewayGroupDetail>('GET', `/sessions/${id}/groups/${groupId}`),
    listContacts: (id) => listAll(`/sessions/${id}/contacts`),
    getContact: (id, contactId) => req('GET', `/sessions/${id}/contacts/${contactId}`),
    async listGroupsWithMembers(id) {
      // One read: a page walk would re-read every group's members on the gateway each time.
      const rows = await req('GET', `/sessions/${id}/groups?limit=${LIST_PAGE_SIZE}&participants=true`);
      return Array.isArray(rows) ? rows : [];
    },
    async resolvePhone(id, contactId) {
      const res = await req<{ phone?: string | null }>('GET', `/sessions/${id}/contacts/${chat(contactId)}/phone`);
      return res?.phone ?? null;
    },
    async profilePicture(id, contactId) {
      const res = await req<{ url?: string | null }>('GET', `/sessions/${id}/contacts/${chat(contactId)}/profile-picture`);
      return res?.url ?? null;
    },
    async checkNumber(id, phone) {
      const res = await req<{ exists?: boolean }>('GET', `/sessions/${id}/contacts/check/${phone}`);
      return res?.exists === true;
    },
    async history(id, chatId, limit) {
      const rows = await req<GatewayHistoryMessage[]>('GET', `/sessions/${id}/messages/${chat(chatId)}/history?limit=${limit}`);
      return Array.isArray(rows) ? rows : [];
    },
    async messagesSince(id, since, offset) {
      const res = await req<{ messages?: GatewayStoredMessage[] }>(
        'GET',
        `/sessions/${id}/messages?since=${since}&orderBy=timestamp&limit=${MESSAGES_PAGE}&offset=${offset}&inlineMedia=false`
      );
      return res?.messages ?? [];
    },
    messageMedia: (id, chatId, messageId) => reqMedia(`/sessions/${id}/messages/${chat(chatId)}/${chat(messageId)}/media`),
    sendText: (id, chatId, text) => req<GatewaySent>('POST', `/sessions/${id}/messages/send-text`, { chatId, text }),
    sendMedia: (id, kind, input) => req<GatewaySent>('POST', `/sessions/${id}/messages/send-${kind}`, input),
    createGroup: (id, name, participants) => req<GatewayGroupDetail>('POST', `/sessions/${id}/groups`, { name, participants }),
    addParticipants: (id, groupId, participants) => req('POST', `/sessions/${id}/groups/${chat(groupId)}/participants`, { participants }),
    removeParticipants: (id, groupId, participants) => req('DELETE', `/sessions/${id}/groups/${chat(groupId)}/participants`, { participants }),
    promoteParticipants: (id, groupId, participants) => req('POST', `/sessions/${id}/groups/${chat(groupId)}/participants/promote`, { participants }),
    demoteParticipants: (id, groupId, participants) => req('POST', `/sessions/${id}/groups/${chat(groupId)}/participants/demote`, { participants }),
    setGroupSubject: (id, groupId, subject) => req('PUT', `/sessions/${id}/groups/${chat(groupId)}/subject`, { subject }),
    setGroupDescription: (id, groupId, description) => req('PUT', `/sessions/${id}/groups/${chat(groupId)}/description`, { description }),
    setGroupPicture: (id, groupId, url) => req('PUT', `/sessions/${id}/groups/${chat(groupId)}/picture`, { url }),
    groupInviteLink: (id, groupId) => req<GatewayInvite>('GET', `/sessions/${id}/groups/${chat(groupId)}/invite-code`),
    revokeGroupInvite: (id, groupId) => req<GatewayInvite>('POST', `/sessions/${id}/groups/${chat(groupId)}/invite-code/revoke`),
  };
}

/** Client that sends the stored (generated) key first, then the master key(s). */
export function createWaClient(baseUrl: string, apiKey: string): WaClient {
  return createWaClientWithKeys(baseUrl, apiKeyCandidates(apiKey));
}

const CONNECTED_STATES = new Set(['READY', 'CONNECTED', 'AUTHENTICATED']);
const PENDING_STATES = new Set([
  'QR_READY',
  'CONNECTING',
  'INITIALIZING',
  'STARTING',
  'SCAN_QR_CODE',
  'AUTHENTICATING',
]);
const ERROR_STATES = new Set(['FAILED', 'ERROR', 'ACTION_REQUIRED']);
const QR_STATES = new Set(['QR_READY', 'SCAN_QR_CODE']);

/** True when the session waits for somebody to scan its QR. */
export const waitsForQr = (raw: string | null | undefined): boolean => QR_STATES.has(String(raw || '').toUpperCase());

/**
 * Map an OpenWA session status to our coarse WaStatus. `engineLoaded: false`
 * means no engine runs the session (e.g. right after a redeploy), so a stored
 * "ready"/"qr_ready" is stale and the session must be started again.
 */
export function mapSessionStatus(
  raw: string | null | undefined,
  engineLoaded?: boolean | null
): 'CONNECTED' | 'CONNECTING' | 'ERROR' | 'DISCONNECTED' {
  const s = String(raw || '').toUpperCase();
  if (ERROR_STATES.has(s)) return 'ERROR';
  const live = CONNECTED_STATES.has(s) || PENDING_STATES.has(s);
  if (live && engineLoaded === false) return 'DISCONNECTED';
  if (CONNECTED_STATES.has(s)) return 'CONNECTED';
  if (PENDING_STATES.has(s)) return 'CONNECTING';
  return 'DISCONNECTED';
}
