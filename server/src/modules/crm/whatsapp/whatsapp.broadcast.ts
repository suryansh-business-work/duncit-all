import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { WaUserLeadModel, type WaUserLeadDoc } from './whatsapp.model';
import {
  WaBroadcastModel,
  WaRecipientModel,
  WaSafetyModel,
  type WaBroadcastDoc,
  type WaRecipientDoc,
  type WaSafetyDoc,
} from './whatsapp.model.ops';
import { runTableQuery, type TableEntityConfig } from '@utils/table-query';
import { whatsappService } from './whatsapp.service';
import { errorText, waLogs } from './whatsapp.logs';
import { leadQueryFilter, selectionFilter, type WaQuery, type WaSelection } from './whatsapp.filters';
import { checkAndSave, checkContent, deliver, personalise, type SendInput, type Sender } from './whatsapp.messages';
import { bulkBlock, getSafety, sendUsage, waSafety } from './whatsapp.safety';
import { syncNewMessages } from './whatsapp.ingest';

/**
 * Bulk sends: one message to many leads, one recipient at a time, within the limits of
 * whatsapp.safety.ts. Who may be written to is decided when the send is prepared AND again the moment
 * each message goes out, so a person who opts out or is flagged meanwhile is left out.
 */
const KEY = 'default';
const DAY_MS = 24 * 60 * 60 * 1000;
export const BROADCAST_LIMITS = { name: 120, recipients: 10_000, sample: 3 } as const;
/** A recipient left SENDING this long (a restart mid-send) is not sent again; its outcome is unknown. */
const STUCK_MS = 10 * 60 * 1000;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const BROADCAST_TABLE: TableEntityConfig = {
  searchFields: ['name', 'text'],
  sortFields: { name: 'name', status: 'status', total: 'total', sent: 'sent', created_at: 'created_at' },
  filterFields: {
    name: { type: 'string' },
    status: { type: 'enum' },
    kind: { type: 'enum' },
    total: { type: 'number' },
    sent: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};
const RECIPIENT_TABLE: TableEntityConfig = {
  searchFields: ['name', 'phone', 'reason'],
  sortFields: { name: 'name', phone: 'phone', status: 'status', sent_at: 'sent_at', replied_at: 'replied_at' },
  filterFields: {
    name: { type: 'string' },
    phone: { type: 'string' },
    status: { type: 'enum' },
    reason: { type: 'string' },
    sent_at: { type: 'date' },
    replied_at: { type: 'date' },
  },
  defaultSort: { sent_at: -1 },
};

type LeadForSend = Pick<
  WaUserLeadDoc,
  | '_id' | 'phone' | 'name' | 'push_name' | 'city' | 'area' | 'source_groups' | 'do_not_campaign' | 'opted_out_at'
  | 'last_sent_at' | 'number_status' | 'messages_sent' | 'messages_received'
>;
const LEAD_FIELDS =
  'phone name push_name city area source_groups do_not_campaign opted_out_at last_sent_at number_status messages_sent messages_received';

/** Why a lead is left out of a bulk send, or null when it may be written to. */
export function skipReason(lead: LeadForSend, safety: Pick<WaSafetyDoc, 'cooldown_days'>, now = new Date()): string | null {
  if (lead.opted_out_at) return 'OPTED_OUT';
  if (lead.do_not_campaign) return 'DO_NOT_CAMPAIGN';
  if (lead.number_status === 'NOT_ON_WHATSAPP') return 'NOT_ON_WHATSAPP';
  const cooldown = safety.cooldown_days * DAY_MS;
  if (lead.last_sent_at && now.getTime() - new Date(lead.last_sent_at).getTime() < cooldown) return 'COOLDOWN';
  return null;
}

const isFirstContact = (lead: LeadForSend): boolean => !lead.messages_sent && !lead.messages_received;

async function selectedLeads(selection: WaSelection): Promise<LeadForSend[]> {
  const filter = await selectionFilter(selection, leadQueryFilter);
  const total = await WaUserLeadModel.countDocuments(filter);
  if (total === 0) throw badInput('No lead matches this selection.');
  if (total > BROADCAST_LIMITS.recipients) throw badInput(`One bulk send takes up to ${BROADCAST_LIMITS.recipients} leads. Narrow the filter.`);
  return WaUserLeadModel.find(filter).select(LEAD_FIELDS).sort({ _id: 1 }).lean<LeadForSend[]>();
}

/** Messages a day that fit the limits, given how many recipients were never written to. */
function dailyCapacity(safety: WaSafetyDoc, eligible: number, firstContacts: number): number {
  const known = eligible - firstContacts;
  if (firstContacts === 0) return safety.daily_limit;
  if (known === 0) return Math.max(1, Math.min(safety.daily_limit, safety.new_contacts_daily_limit));
  return Math.max(1, Math.min(safety.daily_limit, safety.new_contacts_daily_limit + known));
}

function daysNeeded(safety: WaSafetyDoc, eligible: number, firstContacts: number): number {
  if (eligible === 0) return 0;
  const byDaily = Math.ceil(eligible / Math.max(1, safety.daily_limit));
  const byNew = safety.new_contacts_daily_limit > 0 ? Math.ceil(firstContacts / safety.new_contacts_daily_limit) : 0;
  return Math.max(byDaily, byNew);
}

function previewWarnings(text: string, safety: WaSafetyDoc, eligible: number, firstContacts: number, connected: boolean): string[] {
  const checks: [string, boolean][] = [
    ['NOT_CONNECTED', !connected],
    ['MOSTLY_STRANGERS', eligible > 0 && firstContacts / eligible > 0.5],
    ['HAS_LINK', /https?:\/\//i.test(text)],
    ['NO_NAME', text !== '' && !/\{\{(first_)?name/.test(text)],
    ['NO_OPT_OUT', safety.opt_out_footer.trim() === ''],
    ['NEW_CONTACTS_OFF', firstContacts > 0 && safety.new_contacts_daily_limit === 0],
    ['FAILING', safety.consecutive_failures >= safety.max_consecutive_failures],
  ];
  return checks.filter(([, on]) => on).map(([code]) => code);
}

/** The text a lead gets: personalised, with the opt-out line under it. */
export function broadcastText(text: string, lead: LeadForSend | null, footer: string): string {
  const body = personalise(text, lead);
  const line = footer.trim();
  if (!line || body.includes(line)) return body;
  return body ? `${body}\n\n${line}` : line;
}

const toIso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

async function toBroadcast(doc: WaBroadcastDoc) {
  const [pending, replied, safety] = await Promise.all([
    WaRecipientModel.countDocuments({ broadcast_id: doc._id, status: { $in: ['PENDING', 'SENDING'] } }),
    WaRecipientModel.countDocuments({ broadcast_id: doc._id, replied_at: { $ne: null } }),
    getSafety(),
  ]);
  return {
    id: String(doc._id),
    name: doc.name,
    status: doc.status,
    pause_reason: doc.pause_reason ?? null,
    kind: doc.kind,
    text: doc.text ?? '',
    media_url: doc.media_url ?? null,
    file_name: doc.file_name ?? null,
    total: doc.total,
    sent: doc.sent,
    failed: doc.failed,
    skipped: doc.skipped,
    pending,
    replied,
    created_by_name: doc.created_by_name ?? '',
    created_at: toIso((doc as { created_at?: Date }).created_at),
    started_at: toIso(doc.started_at),
    finished_at: toIso(doc.finished_at),
    next_send_at: doc.status === 'RUNNING' ? toIso(safety.next_send_at) : null,
    days_left: Math.ceil(pending / Math.max(1, safety.daily_limit)),
  };
}

const toRecipient = (r: WaRecipientDoc) => ({
  id: String(r._id),
  lead_id: String(r.lead_id),
  phone: r.phone,
  name: r.name ?? '',
  status: r.status,
  reason: r.reason ?? null,
  sent_at: toIso(r.sent_at),
  replied_at: toIso(r.replied_at),
});

async function find(id: string): Promise<WaBroadcastDoc> {
  const doc = await WaBroadcastModel.findOne({ _id: id, connection_key: KEY }).lean<WaBroadcastDoc>();
  if (!doc) throw new GraphQLError('This bulk send is no longer here.', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

export interface BroadcastInput extends Omit<SendInput, 'phone'> {
  name: string;
  selection: WaSelection;
  start?: boolean | null;
}

const ALLOWED_FROM: Record<string, string[]> = {
  START: ['DRAFT'],
  RESUME: ['PAUSED'],
  PAUSE: ['RUNNING'],
  CANCEL: ['DRAFT', 'RUNNING', 'PAUSED'],
};
const STATUS_AFTER: Record<string, WaBroadcastDoc['status']> = { START: 'RUNNING', RESUME: 'RUNNING', PAUSE: 'PAUSED', CANCEL: 'CANCELLED' };

async function assertCanRun(): Promise<void> {
  const conn = await whatsappService.getConnection();
  if (conn.status !== 'CONNECTED') throw badInput('Connect the WhatsApp number first, then start the bulk send.');
}

export const waBroadcasts = {
  async preview(selection: WaSelection, text = '') {
    const [leads, safety, conn] = await Promise.all([selectedLeads(selection), getSafety(), whatsappService.getConnection()]);
    const reasons = leads.map((lead) => skipReason(lead, safety));
    const eligible = leads.filter((_, i) => reasons[i] === null);
    const firstContacts = eligible.filter(isFirstContact).length;
    const count = (code: string) => reasons.filter((reason) => reason === code).length;
    return {
      matched: leads.length,
      eligible: eligible.length,
      do_not_campaign: count('DO_NOT_CAMPAIGN'),
      opted_out: count('OPTED_OUT'),
      cooldown: count('COOLDOWN'),
      not_on_whatsapp: count('NOT_ON_WHATSAPP'),
      blocked: leads.length - eligible.length,
      first_contacts: firstContacts,
      per_day: dailyCapacity(safety, eligible.length, firstContacts),
      days: daysNeeded(safety, eligible.length, firstContacts),
      warnings: previewWarnings(text, safety, eligible.length, firstContacts, conn.status === 'CONNECTED'),
      sample: eligible.slice(0, BROADCAST_LIMITS.sample).map((lead) => ({
        phone: lead.phone,
        name: lead.name || lead.push_name || '',
        text: broadcastText(text, lead, safety.opt_out_footer),
      })),
    };
  },

  async create(input: BroadcastInput, by: Sender) {
    const name = input.name.trim();
    if (!name || name.length > BROADCAST_LIMITS.name) throw badInput(`Give the bulk send a name of up to ${BROADCAST_LIMITS.name} characters.`);
    const content = checkContent(input);
    if (input.start) await assertCanRun();
    const [leads, safety] = await Promise.all([selectedLeads(input.selection), getSafety()]);
    // People written to before go first: they are never held back by the new-people limit.
    const ordered = [...leads].sort((a, b) => Number(isFirstContact(a)) - Number(isFirstContact(b)));
    const rows = ordered.map((lead) => ({ lead, reason: skipReason(lead, safety) }));
    if (rows.every((row) => row.reason !== null)) throw badInput('Every selected lead is left out (opted out, flagged, written to recently or not on WhatsApp).');
    const doc = await WaBroadcastModel.create({
      connection_key: KEY,
      name,
      ...content,
      status: 'DRAFT',
      total: rows.length,
      skipped: rows.filter((row) => row.reason !== null).length,
      created_by: by.id,
      created_by_name: by.name,
    });
    await WaRecipientModel.insertMany(
      rows.map(({ lead, reason }) => ({
        connection_key: KEY,
        broadcast_id: doc._id,
        lead_id: lead._id,
        phone: lead.phone,
        name: lead.name || lead.push_name || '',
        status: reason ? 'SKIPPED' : 'PENDING',
        reason,
      })),
      { ordered: false }
    );
    if (input.start) return waBroadcasts.setStatus(String(doc._id), 'START');
    return toBroadcast(doc.toObject());
  },

  async setStatus(id: string, action: string) {
    const from = ALLOWED_FROM[action];
    if (!from) throw badInput('The action must be START, PAUSE, RESUME or CANCEL.');
    const doc = await find(id);
    if (!from.includes(doc.status)) throw badInput(`A bulk send that is ${doc.status.toLowerCase()} cannot do this.`);
    if (STATUS_AFTER[action] === 'RUNNING') {
      await assertCanRun();
      // Starting again is the person's decision that the earlier failures are dealt with.
      await waSafety.noteSuccess();
    }
    await WaBroadcastModel.updateOne(
      { _id: id, status: { $in: from } },
      {
        $set: {
          status: STATUS_AFTER[action],
          pause_reason: null,
          ...(action === 'START' ? { started_at: new Date() } : {}),
          ...(action === 'CANCEL' ? { finished_at: new Date() } : {}),
        },
      }
    );
    return toBroadcast(await find(id));
  },

  async pauseAll(reason: string | null = null): Promise<number> {
    const res = await WaBroadcastModel.updateMany({ connection_key: KEY, status: 'RUNNING' }, { $set: { status: 'PAUSED', pause_reason: reason } });
    return res.modifiedCount ?? 0;
  },

  async list(query: WaQuery | null | undefined) {
    const page = await runTableQuery<WaBroadcastDoc>(WaBroadcastModel, { connection_key: KEY }, query, BROADCAST_TABLE);
    return { items: await Promise.all(page.docs.map(toBroadcast)), total: page.total, page: page.page, page_size: page.page_size };
  },

  async get(id: string) {
    return toBroadcast(await find(id));
  },

  async recipients(id: string, query: WaQuery | null | undefined) {
    const page = await runTableQuery<WaRecipientDoc>(
      WaRecipientModel,
      { connection_key: KEY, broadcast_id: new Types.ObjectId(id) },
      query,
      RECIPIENT_TABLE
    );
    return { items: page.docs.map(toRecipient), total: page.total, page: page.page, page_size: page.page_size };
  },
};

/** Claim the next recipient so no second run can send to the same person. */
const claimNext = (broadcastId: Types.ObjectId) =>
  WaRecipientModel.findOneAndUpdate(
    { broadcast_id: broadcastId, status: 'PENDING' },
    { $set: { status: 'SENDING' } },
    { sort: { _id: 1 }, returnDocument: 'after' }
  ).lean<WaRecipientDoc>();

async function settle(recipient: WaRecipientDoc, status: 'SENT' | 'FAILED' | 'SKIPPED', reason: string | null): Promise<void> {
  await WaRecipientModel.updateOne({ _id: recipient._id }, { $set: { status, reason, sent_at: status === 'SENT' ? new Date() : null } });
  const field = { SENT: 'sent', FAILED: 'failed', SKIPPED: 'skipped' }[status];
  await WaBroadcastModel.updateOne({ _id: recipient.broadcast_id }, { $inc: { [field]: 1 } });
}

/** Put a claimed recipient back for later. */
const release = (recipient: WaRecipientDoc) => WaRecipientModel.updateOne({ _id: recipient._id }, { $set: { status: 'PENDING' } });

/** Why this recipient must be left out now, after everything that may have changed since the send was prepared. */
async function recheck(recipient: WaRecipientDoc, safety: WaSafetyDoc): Promise<{ lead: LeadForSend | null; reason: string | null }> {
  const lead = await WaUserLeadModel.findOne({ _id: recipient.lead_id, connection_key: KEY }).select(LEAD_FIELDS).lean<LeadForSend>();
  if (!lead) return { lead: null, reason: 'LEAD_DELETED' };
  const reason = skipReason(lead, safety);
  if (reason) return { lead, reason };
  if (safety.check_numbers && lead.number_status === 'UNKNOWN' && !(await checkAndSave(lead.phone))) return { lead, reason: 'NOT_ON_WHATSAPP' };
  return { lead, reason: null };
}

async function pause(broadcast: WaBroadcastDoc, reason: string): Promise<void> {
  await WaBroadcastModel.updateOne({ _id: broadcast._id, status: 'RUNNING' }, { $set: { status: 'PAUSED', pause_reason: reason } });
  await waLogs.add({
    level: 'WARNING',
    source: 'broadcast',
    code: 'BROADCAST_PAUSED',
    message: `The bulk send "${broadcast.name}" paused by itself.`,
    detail: reason,
    action: 'PAUSE_SENDING',
    key: String(broadcast._id),
  });
}

async function finishIfDone(broadcast: WaBroadcastDoc): Promise<boolean> {
  const left = await WaRecipientModel.exists({ broadcast_id: broadcast._id, status: { $in: ['PENDING', 'SENDING'] } });
  if (left) return false;
  await WaBroadcastModel.updateOne({ _id: broadcast._id, status: 'RUNNING' }, { $set: { status: 'DONE', finished_at: new Date() } });
  return true;
}

async function newContactsLeft(safety: WaSafetyDoc): Promise<boolean> {
  return (await sendUsage()).new_contacts_today < safety.new_contacts_daily_limit;
}

/** Pause a send whose last message failed in a way more messages would only make worse. */
async function reactToFailure(broadcast: WaBroadcastDoc, safety: WaSafetyDoc, code: string, streak: number): Promise<void> {
  const serious = code === 'ACCOUNT_RESTRICTED' || code === 'SESSION_NOT_READY' || code === 'KEY_REFUSED' || code === 'GATEWAY_UNREACHABLE';
  if (safety.auto_pause && (serious || streak >= safety.max_consecutive_failures)) await pause(broadcast, code);
}

/** Send one message of one running bulk send, if the limits allow one now. */
async function sendOne(broadcast: WaBroadcastDoc, safety: WaSafetyDoc): Promise<void> {
  const recipient = await claimNext(broadcast._id);
  if (!recipient) {
    await finishIfDone(broadcast);
    return;
  }
  const { lead, reason } = await recheck(recipient, safety);
  if (reason || !lead) {
    await settle(recipient, 'SKIPPED', reason);
    return;
  }
  if (isFirstContact(lead) && !(await newContactsLeft(safety))) {
    await release(recipient);
    // Nobody new today: tomorrow's allowance reopens the queue.
    await WaSafetyModel.updateOne({ connection_key: KEY }, { $set: { next_send_at: new Date(Date.now() + 15 * 60 * 1000) } });
    return;
  }
  const result = await deliver(
    {
      phone: recipient.phone,
      kind: broadcast.kind,
      text: broadcastText(broadcast.text ?? '', lead, safety.opt_out_footer),
      media_url: broadcast.media_url ?? null,
      file_name: broadcast.file_name ?? null,
      mime_type: broadcast.mime_type ?? null,
    },
    { id: broadcast.created_by ? String(broadcast.created_by) : null, name: broadcast.created_by_name ?? '' },
    broadcast._id
  );
  await settle(recipient, result.ok ? 'SENT' : 'FAILED', result.ok ? null : (result.message.error ?? result.code ?? null));
  await waSafety.bookNext(safety);
  if (!result.ok) await reactToFailure(broadcast, safety, result.code ?? '', result.streak ?? 0);
}

async function unstick(): Promise<void> {
  const stuck = await WaRecipientModel.find({
    connection_key: KEY,
    status: 'SENDING',
    updated_at: { $lt: new Date(Date.now() - STUCK_MS) },
  }).lean<WaRecipientDoc[]>();
  await inSequence(stuck, (recipient) => settle(recipient, 'FAILED', 'INTERRUPTED'));
}

/** One tick of the sender. Exported for tests. */
export async function runBroadcastTick(): Promise<void> {
  const broadcast = await WaBroadcastModel.findOne({ connection_key: KEY, status: 'RUNNING' }).sort({ started_at: 1 }).lean<WaBroadcastDoc>();
  if (!broadcast) return;
  await unstick();
  if (await bulkBlock()) return;
  const safety = await getSafety();
  const conn = await whatsappService.refreshStatus();
  if (conn.status !== 'CONNECTED') {
    if (safety.auto_pause) await pause(broadcast, conn.last_error ?? 'NOT_CONNECTED');
    return;
  }
  try {
    await sendOne(broadcast, safety);
  } catch (error) {
    await waLogs.error('broadcast', error, 'A bulk send step failed.');
    await waSafety.bookNext(safety);
    if (safety.auto_pause) await pause(broadcast, errorText(error).slice(0, 200));
  }
}

const SESSION_CODES = ['SESSION_LOST', 'SESSION_NOT_READY', 'GATEWAY_UNREACHABLE', 'GATEWAY_TIMEOUT'];

async function noteStatusChange(): Promise<void> {
  const conn = await whatsappService.getConnection();
  // Nobody linked the number: there is nothing to lose or to report.
  if (!conn.connected_at) return;
  const fresh = await whatsappService.refreshStatus();
  const safety = await getSafety();
  if (safety.last_status === fresh.status) return;
  await WaSafetyModel.updateOne({ connection_key: KEY }, { $set: { last_status: fresh.status } });
  if (fresh.status === 'CONNECTED') {
    await waLogs.autoResolve(SESSION_CODES);
    return;
  }
  if (fresh.status === 'CONNECTING' || safety.last_status === null) return;
  await waLogs.add({
    level: 'ERROR',
    source: 'session',
    code: /restrict/i.test(fresh.last_error ?? '') ? 'ACCOUNT_RESTRICTED' : 'SESSION_LOST',
    message: 'The linked WhatsApp number is no longer connected.',
    detail: fresh.last_error ?? '',
    action: 'RECONNECT',
  });
}

/** Watch the session and read new messages. Exported for tests. */
export async function runMessageTick(): Promise<void> {
  await noteStatusChange();
  await syncNewMessages();
}

const BROADCAST_TICK_MS = 10_000;
const MESSAGE_TICK_MS = 60_000;

export function startWaLeadSchedulers(): () => void {
  const stopSender = startClusterJob({
    component: 'crm-whatsapp',
    operation: 'broadcast',
    firstDelayMs: 45_000,
    intervalMs: BROADCAST_TICK_MS,
    run: runBroadcastTick,
  });
  const stopMessages = startClusterJob({
    component: 'crm-whatsapp',
    operation: 'messages',
    firstDelayMs: 60_000,
    intervalMs: MESSAGE_TICK_MS,
    run: runMessageTick,
  });
  return () => {
    stopSender();
    stopMessages();
  };
}
