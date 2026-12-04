import type { WaClient } from '@modules/crm/whatsapp/whatsapp.client';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { logs } from '@observability/log';
import { WaCommunityModel, WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { WaLeadMessageModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { errorMessage } from '@modules/crm/whatsapp/whatsapp.service';
import { CHAT_ID_HELP, parseChatId, type WaChatRef } from '@modules/crm/whatsapp/whatsapp.chat-id';
import { capabilityByOp, engineRefuses } from './capabilities/registry';
import { resolveAccount, type ResolvedAccount } from './openwa.accounts';
import { currentEngine } from './openwa.engine';
import { capabilityRef, failure, reasonForStatus, type EvidenceCapability, type EvidenceScope, type EvidenceSource, type OpenWaEvidence, type Verification } from './openwa.envelope';
import { fromCrm, fromLive, fromStore, type CrmMessageRow, type HistoryMessage } from './openwa.history-map';
import { withEventDetails } from './openwa.history-events';
import type { OpenWaSettings } from './openwa.settings';

/**
 * openwa_chat_history / openwa_group_chat_history: the messages of any chat — a person (number, JID or
 * privacy id), a group or community, a channel — with where they came from and how complete they are.
 *
 *   LIVE    WhatsApp Web on the linked account, now (whatsapp-web.js engine).
 *   CACHED  what the gateway stored as messages arrived, else the CRM's own copy.
 *   AUTO    live, and the cache when live cannot answer — said so in the reasons.
 *
 * An unreadable history is never reported as an empty one: it is UNVERIFIED, with every reason.
 */

export const HISTORY_LIMITS = { defaultLimit: 50, maxLimit: 500, liveShallow: 100 } as const;
export type HistoryMode = 'LIVE' | 'CACHED' | 'AUTO';
const HISTORY_OP = 'MessageController_getChatHistory';
const KEY = 'default';

export interface HistoryInput {
  account_id?: string | null;
  chat_id: string;
  limit?: number | null;
  mode?: HistoryMode | null;
  since?: string | null;
  until?: string | null;
}

export interface ChatInfo {
  jid: string;
  kind: string;
  name: string | null;
  is_community: boolean;
  community_jid: string | null;
  description: string | null;
  participants_count: number | null;
}

export interface ChatHistoryAnswer {
  evidence: OpenWaEvidence;
  chat: ChatInfo | null;
  messages: HistoryMessage[];
  live_read_at: string | null;
  cache_newest_at: string | null;
}

interface Window {
  since: number | null;
  until: number | null;
}

interface Read {
  messages: HistoryMessage[];
  source: EvidenceSource;
  live: boolean;
  total: number | null;
}

type Attempt = { ok: true; read: Read } | { ok: false; reason: string; unsupported: boolean };

const toMs = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
};

const inWindow = (m: HistoryMessage, w: Window): boolean => {
  const at = toMs(m.timestamp);
  if (at === null) return w.since === null && w.until === null;
  return (w.since === null || at >= w.since) && (w.until === null || at < w.until);
};

async function readLive(client: WaClient, account: ResolvedAccount, chat: WaChatRef, limit: number, w: Window): Promise<Attempt> {
  const engine = await currentEngine(client);
  const capability = capabilityByOp(HISTORY_OP);
  if (capability && engine && engineRefuses(capability, engine)) {
    return { ok: false, unsupported: true, reason: `Live history needs the whatsapp-web.js engine; the gateway runs ${engine}.` };
  }
  const query = { limit, includeMedia: false, ...(limit > HISTORY_LIMITS.liveShallow ? { deep: true } : {}) };
  const path = `/sessions/${encodeURIComponent(account.sessionId)}/messages/${encodeURIComponent(chat.jid)}/history`;
  try {
    const answer = await client.call({ method: 'GET', path, query });
    if (answer.status >= 300) return { ok: false, unsupported: answer.status === 501, reason: `Live: ${reasonForStatus(answer.status, answer.error)}` };
    const rows = Array.isArray(answer.data) ? answer.data : [];
    return { ok: true, read: { messages: rows.map((row) => fromLive(row, chat.jid)).filter((m) => inWindow(m, w)), source: 'OPENWA_LIVE', live: true, total: null } };
  } catch (error) {
    return { ok: false, unsupported: false, reason: `Live: ${errorMessage(error) || 'the gateway could not be reached.'}` };
  }
}

async function readStore(client: WaClient, account: ResolvedAccount, chat: WaChatRef, limit: number, w: Window): Promise<Attempt> {
  const query: Record<string, string | number | boolean> = { chatId: chat.jid, limit, orderBy: 'timestamp', inlineMedia: false };
  if (w.since !== null) query.since = w.since;
  if (w.until !== null) query.until = w.until;
  try {
    const answer = await client.call({ method: 'GET', path: `/sessions/${encodeURIComponent(account.sessionId)}/messages`, query });
    if (answer.status >= 300) return { ok: false, unsupported: false, reason: `Gateway store: ${reasonForStatus(answer.status, answer.error)}` };
    const data = (answer.data ?? {}) as { messages?: unknown[]; total?: number };
    const rows = Array.isArray(data.messages) ? data.messages : [];
    return { ok: true, read: { messages: rows.map(fromStore), source: 'OPENWA_STORE', live: false, total: typeof data.total === 'number' ? data.total : null } };
  } catch (error) {
    return { ok: false, unsupported: false, reason: `Gateway store: ${errorMessage(error) || 'the gateway could not be reached.'}` };
  }
}

async function readCrm(chat: WaChatRef, limit: number, w: Window): Promise<Read> {
  const filter: Record<string, unknown> = { connection_key: KEY };
  if (chat.kind === 'GROUP') filter.group_jid = chat.jid;
  else if (chat.phone) Object.assign(filter, { phone: chat.phone, group_jid: null });
  else filter.chat_jid = chat.jid;
  const at: Record<string, Date> = {};
  if (w.since !== null) at.$gte = new Date(w.since);
  if (w.until !== null) at.$lt = new Date(w.until);
  if (Object.keys(at).length > 0) filter.sent_at = at;
  const rows = await WaLeadMessageModel.find(filter).sort({ sent_at: -1 }).limit(limit).lean<CrmMessageRow[]>();
  return { messages: rows.map(fromCrm), source: 'DUNCIT_CACHE', live: false, total: null };
}

/** Live first when asked; the cache on the way down, each failure kept as a reason. */
async function readHistory(client: WaClient, account: ResolvedAccount, chat: WaChatRef, limit: number, mode: HistoryMode, w: Window) {
  const reasons: string[] = [];
  let unsupported = false;
  if (mode !== 'CACHED') {
    const live = await readLive(client, account, chat, limit, w);
    if (live.ok) return { read: live.read, reasons, unsupported };
    reasons.push(live.reason);
    unsupported = live.unsupported;
    if (mode === 'LIVE') return { read: null, reasons, unsupported };
  }
  const store = await readStore(client, account, chat, limit, w);
  if (store.ok && store.read.messages.length > 0) return { read: store.read, reasons, unsupported };
  if (!store.ok) reasons.push(store.reason);
  const crm = await readCrm(chat, limit, w);
  if (crm.messages.length > 0) return { read: crm, reasons, unsupported };
  // The gateway's store answered, and holds nothing in range: a verified empty answer.
  if (store.ok) return { read: store.read, reasons, unsupported };
  return { read: null, reasons, unsupported };
}

/** The group's details as WhatsApp gives them now; null when it cannot say (the stored copy is used). */
async function liveGroup(client: WaClient, account: ResolvedAccount, jid: string): Promise<Record<string, unknown> | null> {
  try {
    const answer = await client.call({ method: 'GET', path: `/sessions/${encodeURIComponent(account.sessionId)}/groups/${encodeURIComponent(jid)}` });
    return answer.status < 300 && answer.data && typeof answer.data === 'object' ? (answer.data as Record<string, unknown>) : null;
  } catch (error) {
    logs.server.warn('platform.openwa', 'liveGroup', { error });
    return null;
  }
}

async function chatInfo(client: WaClient, account: ResolvedAccount, chat: WaChatRef): Promise<ChatInfo> {
  const info: ChatInfo = { jid: chat.jid, kind: chat.kind, name: null, is_community: false, community_jid: null, description: null, participants_count: null };
  if (chat.kind !== 'GROUP') return info;
  const [stored, community, group] = await Promise.all([
    WaGroupModel.findOne({ connection_key: KEY, group_jid: chat.jid }).select('name community_jid members_count description').lean(),
    WaCommunityModel.exists({ connection_key: KEY, community_jid: chat.jid }),
    liveGroup(client, account, chat.jid),
  ]);
  info.name = (typeof group?.name === 'string' && group.name) || stored?.name || null;
  info.is_community = community !== null;
  info.community_jid = (typeof group?.linkedParentJID === 'string' && group.linkedParentJID) || stored?.community_jid || null;
  info.description = (typeof group?.description === 'string' ? group.description : stored?.description || null)?.slice(0, 1_000) ?? null;
  info.participants_count = Array.isArray(group?.participants) ? group.participants.length : (stored?.members_count ?? null);
  return info;
}

function completeness(read: Read, limit: number): { has_more: boolean | null; complete: boolean; note: string } {
  const returned = read.messages.length;
  if (read.total !== null) {
    const more = returned < read.total;
    return { has_more: more, complete: !more, note: more ? `${read.total} stored; ${returned} returned.` : 'Every stored message in range was returned.' };
  }
  if (returned >= limit) return { has_more: true, complete: false, note: 'More messages may exist; raise limit (up to 500) or narrow since/until.' };
  const note = read.live
    ? 'Every message WhatsApp Web holds on this account for the range was read; older ones may exist only on the phone.'
    : 'Every cached message in range was returned; the cache holds only what arrived while Duncit was reading.';
  return { has_more: false, complete: true, note };
}

function verificationOf(read: Read, reasons: string[], hasMore: boolean | null): Verification {
  if (read.messages.length === 0) return reasons.length > 0 ? 'UNVERIFIED' : 'NO_DATA';
  return hasMore || reasons.length > 0 ? 'PARTIALLY_VERIFIED' : 'VERIFIED';
}

export interface HistoryRequest {
  input: HistoryInput;
  settings: OpenWaSettings;
  groupsOnly: boolean;
}

const EMPTY_ANSWER = { chat: null, messages: [], live_read_at: null, cache_newest_at: null };

interface Target {
  chat: WaChatRef;
  account: ResolvedAccount;
  scope: EvidenceScope;
  client: WaClient;
}

type Targeted = { ok: true; target: Target } | { ok: false; answer: ChatHistoryAnswer };

const refused = (evidence: OpenWaEvidence): Targeted => ({ ok: false, answer: { ...EMPTY_ANSWER, evidence } });

/** The chat, the account that reads it and the gateway — or the reason the request stops here. */
async function targetOf({ input, settings, groupsOnly }: HistoryRequest, ref: EvidenceCapability | null): Promise<Targeted> {
  const chat = parseChatId(input.chat_id);
  if (!chat || (groupsOnly && chat.kind !== 'GROUP')) {
    const message = groupsOnly ? `chat_id must be a group id (…@g.us). ${CHAT_ID_HELP}` : CHAT_ID_HELP;
    return refused(failure('INVALID_INPUT', message, { capability: ref, source: 'DUNCIT_REGISTRY' }));
  }
  const chatScope = { chat_id: chat.jid, chat_kind: chat.kind };
  if (settings.blocked_chats.includes(chat.jid)) {
    const scope = { account_id: null, account_phone: null, ...chatScope };
    const message = `${chat.jid} is closed to OpenWA tools (Tech › OpenWA › Settings).`;
    return refused(failure('CHAT_NOT_ALLOWED', message, { capability: ref, scope, source: 'DUNCIT_REGISTRY' }));
  }
  const found = await resolveAccount(input.account_id ?? null, settings);
  if (!found.ok) return refused(failure(found.code, found.message, { capability: ref, source: 'DUNCIT_REGISTRY' }));
  const scope = { account_id: found.account.id, account_phone: found.account.phone, ...chatScope };
  try {
    return { ok: true, target: { chat, account: found.account, scope, client: await gatewayClient() } };
  } catch (error) {
    return refused(failure('GATEWAY_UNREACHABLE', errorMessage(error) || 'The WhatsApp gateway is not set up.', { capability: ref, scope }));
  }
}

interface Answered {
  read: Read;
  reasons: string[];
  info: ChatInfo;
  limit: number;
}

async function answerOf({ read, reasons, info, limit }: Answered, scope: EvidenceScope, ref: EvidenceCapability | null): Promise<ChatHistoryAnswer> {
  const messages = (await withEventDetails(read.messages)).sort((a, b) => (toMs(b.timestamp) ?? 0) - (toMs(a.timestamp) ?? 0));
  const done = completeness(read, limit);
  const now = new Date().toISOString();
  return {
    chat: info,
    messages,
    live_read_at: read.live ? now : null,
    cache_newest_at: read.live ? null : (messages[0]?.timestamp ?? null),
    evidence: {
      status: 'OK',
      verification: verificationOf(read, reasons, done.has_more),
      source: read.source,
      live: read.live,
      synced_at: now,
      timezone: 'UTC',
      scope,
      capability: ref,
      evidence_ids: messages.slice(0, 20).map((m) => m.id).filter(Boolean),
      page: { limit, offset: null, returned: messages.length, has_more: done.has_more, complete: done.complete },
      error: null,
      reasons: [...reasons, done.note, 'Reactions and delivery status come from events Duncit received since its webhook was registered.'],
      data: null,
    },
  };
}

export async function chatHistory(request: HistoryRequest): Promise<ChatHistoryAnswer> {
  const capability = capabilityByOp(HISTORY_OP);
  const ref = capability ? capabilityRef(capability, null, null) : null;
  const targeted = await targetOf(request, ref);
  if (!targeted.ok) return targeted.answer;
  const { chat, account, scope, client } = targeted.target;
  const { input } = request;
  const limit = Math.min(HISTORY_LIMITS.maxLimit, Math.max(1, Math.trunc(input.limit ?? HISTORY_LIMITS.defaultLimit)));
  const window: Window = { since: toMs(input.since), until: toMs(input.until) };
  const mode = input.mode ?? 'AUTO';
  const [{ read, reasons, unsupported }, info] = await Promise.all([readHistory(client, account, chat, limit, mode, window), chatInfo(client, account, chat)]);
  if (read) return answerOf({ read, reasons, info, limit }, scope, ref);
  const code = unsupported && mode === 'LIVE' ? 'ENGINE_UNSUPPORTED' : 'GATEWAY_ERROR';
  const message = 'The history of this chat could not be read; nothing is known about its messages from this request.';
  return { ...EMPTY_ANSWER, chat: info, evidence: failure(code, message, { capability: ref, scope, reasons: [message, ...reasons] }) };
}
