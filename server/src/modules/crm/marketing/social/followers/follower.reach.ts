import { messagingPageOf } from '../providers/meta.messaging';
import { SocialConversationModel } from '../social.conversation.model';
import { SocialAccountModel } from '../social.model';
import { loadSocialSettings } from '../social.settings';
import type { SocialAccountStatus, SocialPlatform, SocialProvider, SocialWindowState } from '../social.types';
import { DM_PERMISSION, HUMAN_AGENT_WINDOW_MS, STANDARD_WINDOW_MS, isWindowed, missingDmPermission, windowOn } from '../social.window';
import type { SocialFollowerDoc } from './follower.model';
import { usernameKey, type FollowerReach, type FollowerReason } from './follower.types';

/**
 * Whether a follower can be messaged, and how: from here (NOW), by hand in the
 * network's own app (BY_HAND), or not at all (NONE). The one place this is
 * decided: the list shows it, its filter asks it and every send checks it.
 *
 * - Instagram and Facebook let a business message only a person who wrote to
 *   it, inside Meta's window. A follower who never wrote is messaged by hand.
 * - X lets an account message a follower who takes its DMs.
 * - YouTube has no messages; Threads and LinkedIn have none in their API.
 *
 * A send to several people is held tighter (`bulk`): only to those who wrote to
 * us, and on Meta only inside the 24 hours. The networks forbid an unasked
 * message sent to many, and take accounts away for it.
 */
export interface ReachAccount {
  _id: unknown;
  platform: SocialPlatform;
  provider: SocialProvider;
  external_id: string;
  status: SocialAccountStatus;
  scopes?: string[] | null;
  meta?: unknown;
}

interface Chat {
  id: string;
  last_inbound_at: Date | null;
  opted_out: boolean;
}

export interface ReachContext {
  /** Whether each account may message now, by id. An account that is gone is not in it. */
  ready: ReadonlyMap<string, boolean>;
  chatById: ReadonlyMap<string, Chat>;
  chatByName: ReadonlyMap<string, Chat>;
  humanAgent: boolean;
  now: number;
}

export interface FollowerReachability {
  reach: FollowerReach;
  reason: FollowerReason;
  /** READY when the person may be in a send to several; else why not. */
  bulk: FollowerReason;
  /** The chat with them, when there is one. */
  conversation_id: string | null;
  window_state: SocialWindowState | null;
  window_closes_at: Date | null;
}

/** The networks a person can be messaged on by hand although their API has no messages. */
const BY_HAND_ONLY = new Set<SocialPlatform>(['THREADS', 'LINKEDIN']);

/** Whether the account may send messages now: connected, allowed to, and (Meta) linked to a Page. */
export function readyToMessage(account: ReachAccount): boolean {
  if (account.status === 'EXPIRED' || missingDmPermission(account) !== null) return false;
  return !isWindowed(account.platform) || messagingPageOf({ ...account, meta: (account.meta ?? {}) as Record<string, string> }) !== null;
}

const REACH_FIELDS = 'platform provider external_id status scopes meta';
export const reachAccounts = (filter: Record<string, unknown> = {}): Promise<ReachAccount[]> =>
  SocialAccountModel.find(filter).select(REACH_FIELDS).lean<ReachAccount[]>().exec();

type Person = Pick<SocialFollowerDoc, 'account_id' | 'external_id' | 'username'>;
const keyOf = (accountId: string, part: string) => `${accountId}:${part}`;

/** What these followers are judged by, in three queries however many they are. */
export async function reachContext(people: readonly Person[], now = Date.now()): Promise<ReachContext> {
  const accountIds = [...new Set(people.map((person) => person.account_id))];
  const ids = people.map((person) => person.external_id).filter(Boolean);
  const names = people.flatMap((person) => (person.username ? [person.username, usernameKey(person.username)] : []));
  const [accounts, chats, settings] = await Promise.all([
    reachAccounts({ _id: { $in: accountIds } }),
    SocialConversationModel.find({
      account_id: { $in: accountIds },
      $or: [{ 'participant.external_id': { $in: ids } }, { 'participant.username': { $in: names } }],
    })
      .select('account_id participant.external_id participant.username last_inbound_at opted_out')
      .lean(),
    loadSocialSettings(),
  ]);
  const chatById = new Map<string, Chat>();
  const chatByName = new Map<string, Chat>();
  for (const doc of chats) {
    const chat: Chat = { id: String(doc._id), last_inbound_at: doc.last_inbound_at ?? null, opted_out: Boolean(doc.opted_out) };
    chatById.set(keyOf(doc.account_id, doc.participant.external_id), chat);
    const name = usernameKey(doc.participant.username ?? '');
    if (name) chatByName.set(keyOf(doc.account_id, name), chat);
  }
  return { ready: new Map(accounts.map((account) => [String(account._id), readyToMessage(account)])), chatById, chatByName, humanAgent: settings.human_agent_replies, now };
}

const chatWith = (person: Person, ctx: ReachContext): Chat | null =>
  ctx.chatById.get(keyOf(person.account_id, person.external_id)) ?? ctx.chatByName.get(keyOf(person.account_id, usernameKey(person.username))) ?? null;

type Verdict = Pick<FollowerReachability, 'reach' | 'reason'>;
const none = (reason: FollowerReason): Verdict => ({ reach: 'NONE', reason });
const byHand = (reason: FollowerReason): Verdict => ({ reach: 'BY_HAND', reason });
const NOW: Verdict = { reach: 'NOW', reason: 'READY' };

type Judged = Person & Pick<SocialFollowerDoc, 'platform' | 'state' | 'do_not_message' | 'receives_dm'>;

/** What holds whatever the network: the person is not to be messaged, or the network has no messages. */
function refusalOf(person: Judged, chat: Chat | null): Verdict | null {
  if (person.do_not_message) return none('DO_NOT_MESSAGE');
  if (chat?.opted_out) return none('OPTED_OUT');
  if (person.state !== 'FOLLOWING') return none('LEFT');
  if (DM_PERMISSION[person.platform]) return null;
  return BY_HAND_ONLY.has(person.platform) && person.username ? byHand('NO_API') : none('NO_API');
}

/** Meta: a person who wrote, inside the window. */
function metaVerdict(chat: Chat | null, state: SocialWindowState): Verdict {
  if (!chat?.last_inbound_at) return byHand('NEVER_WROTE');
  return state === 'CLOSED' ? byHand('WINDOW_CLOSED') : NOW;
}

/** X: a follower whose DMs it takes, or who wrote to us. */
function xVerdict(person: Judged, chat: Chat | null): Verdict {
  if (chat?.last_inbound_at) return NOW;
  if (person.receives_dm === false) return none('DMS_CLOSED');
  return person.external_id ? NOW : byHand('NO_ID');
}

/** Meta's and X's rules alike forbid an unasked message to many; only a fresh reply goes to several. */
function bulkReason(verdict: Verdict, chat: Chat | null, state: SocialWindowState): FollowerReason {
  if (verdict.reach !== 'NOW') return verdict.reason;
  if (!chat?.last_inbound_at) return 'NEVER_WROTE';
  return state === 'OPEN' ? 'READY' : 'WINDOW_CLOSED';
}

export function reachOf(person: Judged, ctx: ReachContext): FollowerReachability {
  const chat = chatWith(person, ctx);
  const window = windowOn(person.platform, chat?.last_inbound_at, ctx.now, ctx.humanAgent);
  const judge = (): Verdict => {
    const refusal = refusalOf(person, chat);
    if (refusal) return refusal;
    if (!ctx.ready.get(person.account_id)) return byHand('ACCOUNT_NOT_READY');
    return isWindowed(person.platform) ? metaVerdict(chat, window.state) : xVerdict(person, chat);
  };
  const verdict = judge();
  const windowed = isWindowed(person.platform) && Boolean(chat?.last_inbound_at);
  return {
    ...verdict,
    bulk: bulkReason(verdict, chat, window.state),
    conversation_id: chat?.id ?? null,
    window_state: windowed ? window.state : null,
    window_closes_at: windowed ? window.closes_at : null,
  };
}

interface OpenChat {
  account_id: string;
  participant: { external_id: string; username?: string | null };
}

const chatsWhere = (filter: Record<string, unknown>): Promise<OpenChat[]> =>
  SocialConversationModel.find(filter).select('account_id participant.external_id participant.username').lean<OpenChat[]>().exec();

const peopleOf = (chats: readonly OpenChat[], accountId: string): Record<string, unknown> => {
  const own = chats.filter((chat) => chat.account_id === accountId);
  return {
    $or: [
      { external_id: { $in: own.map((chat) => chat.participant.external_id) } },
      { username_key: { $in: own.map((chat) => usernameKey(chat.participant.username ?? '')).filter(Boolean) } },
    ],
  };
};

/**
 * The followers reachOf answers NOW for, as a filter: on Meta those of an open
 * chat, on X those who take DMs or wrote to us, neither opted out nor marked.
 * Null when no account can send anything.
 */
export async function reachNowFilter(now = Date.now()): Promise<Record<string, unknown> | null> {
  const [accounts, settings] = await Promise.all([reachAccounts(), loadSocialSettings()]);
  const ready = accounts.filter(readyToMessage);
  if (ready.length === 0) return null;
  const meta = ready.filter(({ platform }) => isWindowed(platform)).map(({ _id }) => String(_id));
  const x = ready.filter(({ platform }) => !isWindowed(platform)).map(({ _id }) => String(_id));
  const since = new Date(now - (settings.human_agent_replies ? HUMAN_AGENT_WINDOW_MS : STANDARD_WINDOW_MS));
  const [open, wrote, optedOut] = await Promise.all([
    chatsWhere({ account_id: { $in: meta }, last_inbound_at: { $gt: since } }),
    chatsWhere({ account_id: { $in: x }, last_inbound_at: { $ne: null } }),
    chatsWhere({ account_id: { $in: [...meta, ...x] }, opted_out: true }),
  ]);
  const takesDms = { external_id: { $gt: '' }, receives_dm: { $ne: false } };
  const perAccount = [
    ...meta.map((id) => ({ account_id: id, ...peopleOf(open, id) })),
    ...x.map((id) => ({ account_id: id, $or: [takesDms, peopleOf(wrote, id)] })),
  ];
  const stopped = [...new Set(optedOut.map((chat) => chat.account_id))].map((id) => ({ account_id: id, ...peopleOf(optedOut, id) }));
  return {
    state: 'FOLLOWING',
    do_not_message: { $ne: true },
    $or: perAccount,
    ...(stopped.length > 0 ? { $nor: stopped } : {}),
  };
}
