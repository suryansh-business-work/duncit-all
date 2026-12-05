import { randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { DEFAULT_WA_ENGINE, WA_ENGINES, WaConnectionModel, type WaConnectionDoc, type WaEngine } from './whatsapp.model';
import { BAILEYS_NOT_SET_UP, engineAvailable } from './whatsapp.routing';
import { WaBroadcastModel, WaLeadMessageModel, WaSafetyModel } from './whatsapp.model.ops';
import { gatewayClient } from './whatsapp.gateway';
import { waLogs } from './whatsapp.logs';
import { normalizePhone } from './whatsapp.phone';
import { DEFAULT_ACCOUNT, forgetLink, isNotFound, whatsappService, type WaConnectionRow } from './whatsapp.service';

/**
 * The WhatsApp accounts linked to the gateway. Each is one gateway session and one WaConnection row:
 * adding one starts a session and shows its QR (or a code to type on the phone), logging one out
 * unlinks it on WhatsApp and frees its place. Every reader and sender picks its account here.
 */

/** Each linked account is a browser of its own on the gateway, so there is a ceiling. */
export const WA_ACCOUNT_LIMIT = 5;
/** A QR nobody has looked at for this long is switched off. */
const QR_IDLE_MS = 10 * 60 * 1000;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export interface AccountActor {
  id: string;
  name: string;
}

type AccountOrder = Pick<WaConnectionDoc, 'key'>;
/** The first account first, then in the order they were added. */
const firstAccountFirst = (a: AccountOrder, b: AccountOrder): number => Number(b.key === DEFAULT_ACCOUNT) - Number(a.key === DEFAULT_ACCOUNT);

async function allAccounts(): Promise<WaConnectionRow[]> {
  await whatsappService.getConnection();
  const rows = await WaConnectionModel.find().sort({ created_at: 1, _id: 1 });
  return [...rows].sort(firstAccountFirst);
}

/**
 * One account per number. A number can also be linked on the other engine as its companion (the same
 * phone as a second linked device, for what only that engine can do); the companion runs only the
 * capabilities asked of it by account id (group creation, OpenWA tools) and never reads, extracts or
 * sends for the number, so nothing is read or sent twice.
 */
export function withoutCompanions<T extends Pick<WaConnectionDoc, 'phone'>>(accounts: readonly T[]): T[] {
  const seen = new Set<string>();
  return accounts.filter((account) => {
    if (!account.phone) return true;
    if (seen.has(account.phone)) return false;
    seen.add(account.phone);
    return true;
  });
}

/** Every account that can be used right now, one per number. */
export async function connectedAccounts(): Promise<WaConnectionRow[]> {
  return withoutCompanions((await allAccounts()).filter((account) => account.status === 'CONNECTED'));
}

/** The account used when nothing says which: the first connected one, else the first. */
export async function primaryAccount(): Promise<WaConnectionRow> {
  const [first] = await connectedAccounts();
  return first ?? whatsappService.getConnection();
}

/** The first of these accounts with one of these numbers, else the first of them. */
export const pickAmong = (accounts: readonly WaConnectionRow[], phones: readonly string[]): WaConnectionRow | undefined =>
  accounts.find((account) => account.phone && phones.includes(account.phone)) ?? accounts[0];

/** A connected account among these numbers, else the primary one. */
export async function accountAmong(phones: readonly string[]): Promise<WaConnectionRow> {
  return pickAmong(await connectedAccounts(), phones) ?? whatsappService.getConnection();
}

/**
 * The account to write to a person from: the one asked for, else the one they last talked with, else
 * the one that found them, else the primary one. A chat is never moved to another number by itself
 * while its own is connected.
 */
export async function senderFor(phone: string, asked?: string | null, foundBy?: string | null): Promise<WaConnectionRow> {
  if (asked) return whatsappService.getConnection(asked);
  const last = await WaLeadMessageModel.findOne({ phone, group_jid: null, account_phone: { $nin: [null, ''] } })
    .sort({ sent_at: -1 })
    .select('account_phone')
    .lean();
  return accountAmong([last?.account_phone, foundBy].filter((p): p is string => !!p).slice(0, 1));
}

/** Unlink a session on WhatsApp and delete what the gateway keeps of it. False when neither worked. */
async function unlinkSession(sessionId: string): Promise<boolean> {
  const client = await gatewayClient();
  const attempt = async (operation: string, work: Promise<unknown>): Promise<boolean> => {
    try {
      await work;
      return true;
    } catch (error) {
      if (isNotFound(error)) return true;
      logs.server.warn('crm.whatsapp', operation, { error });
      return false;
    }
  };
  const loggedOut = await attempt('account.logout', client.logoutSession(sessionId));
  // Also after a logout: a session with nothing left in it always starts with a fresh QR.
  const deleted = await attempt('account.deleteSession', client.deleteSession(sessionId));
  return loggedOut || deleted;
}

/** Bulk sends of an account that is gone wait for a person to look at them. */
async function pauseSendsOf(account: string): Promise<void> {
  await WaBroadcastModel.updateMany({ account_key: account, status: 'RUNNING' }, { $set: { status: 'PAUSED', pause_reason: 'NOT_CONNECTED' } });
}

/** Free an account's place: the first keeps its (empty) row, a further one is removed. */
async function freePlace(conn: WaConnectionRow): Promise<WaConnectionRow> {
  forgetLink(conn);
  conn.status = 'DISCONNECTED';
  conn.session_id = '';
  conn.last_error = null;
  if (conn.key === DEFAULT_ACCOUNT) {
    await conn.save();
    return conn;
  }
  await WaConnectionModel.deleteOne({ key: conn.key });
  await WaSafetyModel.deleteOne({ connection_key: conn.key });
  return conn;
}

async function unlink(conn: WaConnectionRow): Promise<WaConnectionRow> {
  if (conn.session_id && !(await unlinkSession(conn.session_id))) {
    throw new GraphQLError('The WhatsApp gateway did not answer, so the account is still linked. Try again.');
  }
  await pauseSendsOf(conn.key);
  return freePlace(conn);
}

/** A filter for the rows on this engine; rows from before the engine field are whatsapp-web.js. */
const onSameEngine = (engine: WaEngine) => (engine === DEFAULT_WA_ENGINE ? { engine: { $in: [DEFAULT_WA_ENGINE, null] } } : { engine });

/**
 * The number was linked before on another place of the same engine: the new link is undone, so
 * nothing is read or sent twice. On the other engine it is the number's companion (withoutCompanions).
 */
async function refuseTwin(conn: WaConnectionRow): Promise<WaConnectionRow> {
  if (conn.status !== 'CONNECTED' || !conn.phone) return conn;
  const twin = await WaConnectionModel.exists({ key: { $ne: conn.key }, phone: conn.phone, connected_at: { $lt: conn.connected_at, $ne: null }, ...onSameEngine(conn.engine) });
  if (!twin) return conn;
  await unlinkSession(conn.session_id);
  forgetLink(conn);
  conn.status = 'ERROR';
  conn.session_id = '';
  conn.last_error = 'This WhatsApp number is already linked.';
  await conn.save();
  return conn;
}

const label = (conn: Pick<WaConnectionDoc, 'phone'>): string => (conn.phone ? `+${conn.phone}` : '');

/** The engine asked for, checked: one this stack runs a gateway for. */
function engineOf(raw: string | null | undefined): WaEngine {
  const asked = raw ?? DEFAULT_WA_ENGINE;
  const known = WA_ENGINES.find((engine) => engine === asked);
  if (!known) throw badInput(`Pick an engine: ${WA_ENGINES.join(' or ')}.`);
  if (!engineAvailable(known)) throw badInput(BAILEYS_NOT_SET_UP);
  return known;
}

/**
 * A free place moved to another engine. A session it started on the old engine's gateway (a QR
 * nobody scanned) is removed there first, so nothing keeps running on the gateway it left.
 */
async function onEngine(place: WaConnectionRow, engine: WaEngine): Promise<WaConnectionRow> {
  if (place.engine === engine) return place;
  if (place.session_id && !(await unlinkSession(place.session_id))) {
    throw new GraphQLError('The WhatsApp gateway did not answer, so the free place could not be switched to another engine. Try again.');
  }
  place.engine = engine;
  place.session_id = '';
  place.status = 'DISCONNECTED';
  place.last_error = null;
  await place.save();
  return place;
}

export const waAccounts = {
  /** Every account; `refresh` asks the gateway about each first. */
  async list(options: { refresh?: boolean } = {}): Promise<WaConnectionRow[]> {
    const rows = await allAccounts();
    if (!options.refresh) return rows;
    return Promise.all(rows.map((row) => waAccounts.refresh(row.key)));
  },

  async refresh(account?: string | null): Promise<WaConnectionRow> {
    return refuseTwin(await whatsappService.refreshStatus(account));
  },

  /**
   * Start linking one more account, in a free place when there is one, on the engine asked for
   * (whatsapp-web.js unless said otherwise). Its QR is read with waQr.
   */
  async add(by: AccountActor, rawEngine?: string | null): Promise<WaConnectionRow> {
    const engine = engineOf(rawEngine);
    const rows = await allAccounts();
    const free = rows.find((row) => !row.phone);
    if (!free && rows.length >= WA_ACCOUNT_LIMIT) throw badInput(`Up to ${WA_ACCOUNT_LIMIT} WhatsApp accounts can be linked. Log one out first.`);
    const place = free ? await onEngine(free, engine) : await WaConnectionModel.create({ key: randomBytes(4).toString('hex'), session_id: '', engine });
    const conn = await whatsappService.connect({ account: place.key, restart: place.status === 'ERROR' });
    await waLogs.event('ACCOUNT_ADDED', 'Linking a WhatsApp account was started.', '', by);
    return conn;
  },

  /** Unlink an account on WhatsApp. Its extracted contacts, groups and chats stay. */
  async logout(account: string | null | undefined, by: AccountActor): Promise<WaConnectionRow> {
    const conn = await whatsappService.getConnection(account);
    const number = label(conn);
    const freed = await unlink(conn);
    await waLogs.event('ACCOUNT_LOGGED_OUT', 'A WhatsApp account was logged out.', number, by);
    return freed;
  },

  /** Give up linking an account that was never scanned. */
  async cancelLinking(account: string | null | undefined): Promise<boolean> {
    const conn = await whatsappService.getConnection(account);
    if (conn.phone) throw badInput('This account is linked. Log it out instead.');
    await unlink(conn);
    return true;
  },

  /** A code to type on the phone (Linked devices › Link with phone number) instead of scanning the QR. */
  async pairingCode(account: string | null | undefined, rawPhone: string): Promise<string> {
    const { valid, phone } = normalizePhone(rawPhone);
    if (!valid) throw badInput('Enter a valid phone number (8–15 digits, with country code).');
    const conn = await whatsappService.getConnection(account);
    // Asking WhatsApp for a code for a number that is already linked can end its own link.
    // A companion on the other engine is linked by scanning the QR from the phone's Linked devices.
    const twin = await WaConnectionModel.exists({ phone });
    if (twin) throw badInput('This WhatsApp number is already linked. To link it on the other engine too, scan the QR instead.');
    if (!conn.session_id) throw badInput('Start linking the account first, then ask for the code.');
    const client = await gatewayClient();
    const answer = await client.requestPairingCode(conn.session_id, phone);
    if (!answer?.pairingCode) throw new GraphQLError('WhatsApp did not give a code. Scan the QR instead.');
    return answer.pairingCode;
  },
};

/** Switch off the QRs nobody looks at any more, so an abandoned link does not keep a browser running. */
export async function switchOffIdleQrs(now = new Date()): Promise<number> {
  const idle = await WaConnectionModel.find({ status: 'CONNECTING', qr_seen_at: { $lt: new Date(now.getTime() - QR_IDLE_MS) } });
  const off = await inSequence(idle, async (conn) => {
    try {
      // Asked again first: a phone may have scanned it since, or the number linked before may be back.
      const fresh = await waAccounts.refresh(conn.key);
      if (fresh.phone) return false;
      await unlink(fresh);
      return true;
    } catch (error) {
      logs.server.warn('crm.whatsapp', 'switchOffIdleQrs', { error });
      return false;
    }
  });
  return off.filter(Boolean).length;
}
