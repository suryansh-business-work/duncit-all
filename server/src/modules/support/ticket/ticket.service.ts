import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import {
  TicketModel,
  type ITicket,
  type ITicketMessage,
  type TicketAuthorRole,
  type TicketStatus,
  type TicketCategory,
  type TicketPriority,
} from './ticket.model';
import { isEmailAddress } from '@utils/email';
import { UserModel } from '@modules/access/user/user.model';
import {
  displayFrom,
  userDisplayMap,
  userDisplayOf,
} from '@modules/access/user/user.display';
import { emitToSupportAgents, emitToSupportUser } from '@microservices/chat/support/supportChat.socket';
import { reopenDeadline, reopenExpired } from '@modules/support/reopenWindow';
import { ticketNo } from '@microservices/chat/support/unifiedTickets.service';
import { announceTicket } from './ticket.slack';
import type { ITicketOrderItem } from './ticket.orderItem.model';
import { assertNoOpenItemTicket, checkedIssue, ownOrderItem, type OrderItemTicketInput } from './ticket.orderItem';
import { sendEmail, sendHtmlEmail } from '@services/email/email.service';
import {
  buildTranscriptArtifact,
  type TranscriptData,
  type TranscriptFormat,
} from '@modules/support/transcript';
import {
  paginateDocs,
  paginateDocsRanked,
  supportSearchRegex,
  withColumnFilters,
  type SupportPageOpts,
} from '@modules/support/support.pagination';
import { notifyLater } from '@services/notify/notify.service';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import type { TableFieldConfig } from '@utils/table-query';
import { PaymentModel } from '@modules/finance/payment/payment.model';

const TICKET_SORTABLE = new Set([
  'last_message_at',
  'created_at',
  'status',
  'priority',
  'subject',
  'category',
  'source',
]);

/** Column filters the agent tickets table may send — stored fields only. */
const TICKET_FILTERABLE: Record<string, TableFieldConfig> = {
  subject: { type: 'string' },
  category: { type: 'enum' },
  source: { type: 'enum' },
  status: { type: 'enum' },
  priority: { type: 'enum' },
  last_message_at: { type: 'date' },
  created_at: { type: 'date' },
  order_no: { type: 'string', path: 'order_item.order_no' },
  item_name: { type: 'string', path: 'order_item.name' },
  brand_name: { type: 'string', path: 'order_item.brand_name' },
  issue_type: { type: 'enum', path: 'order_item.issue_type' },
};

/** Display order for the agent list's priority-first sort: the selected
 * priority leads, the rest follow by severity. */
const PRIORITY_FIRST_ORDER: Record<TicketPriority, TicketPriority[]> = {
  HIGH: ['HIGH', 'MEDIUM', 'LOW'],
  MEDIUM: ['MEDIUM', 'HIGH', 'LOW'],
  LOW: ['LOW', 'MEDIUM', 'HIGH'],
};

function fail(code: string, msg: string): never {
  throw new GraphQLError(msg, { extensions: { code } });
}

const REOPEN_EXPIRED_MSG = 'This ticket can no longer be reopened — the 3-day window has passed. Please raise a new ticket.';

/** Statuses a user reply should re-open back to OPEN (they still have a question). */
const USER_REOPENS = new Set<TicketStatus>(['PENDING', 'RESOLVED', 'CLOSED']);

/** Empty actor used when a ticket's user/assignee can't be resolved. */
const EMPTY_ACTOR_EXTRAS = {
  email: null as string | null,
  city: null as string | null,
  state: null as string | null,
  country: null as string | null,
  joined_at: null as string | null,
  is_email_verified: false,
  is_phone_verified: false,
};

async function buildActor(userId: Types.ObjectId | string | null | undefined) {
  if (!userId) return null;
  const u = await UserModel.findById(userId).select(
    'profile.first_name profile.last_name profile.profile_photo profile.city profile.state profile.country auth.email auth.is_email_verified auth.phone.number auth.phone.extension auth.phone.is_verified metadata.created_at'
  );
  if (!u) return null;
  const num = u.auth?.phone?.number || '';
  const ext = u.auth?.phone?.extension
    ? `+${String(u.auth.phone.extension).replace(/^\+/, '')}`
    : '';
  const created = (u as any).metadata?.created_at as Date | undefined;
  return {
    id: String(u._id),
    name: `${u.profile?.first_name ?? ''} ${u.profile?.last_name ?? ''}`.trim() || 'User',
    email: u.auth?.email ?? null,
    phone: num ? `${ext}${num}` : null,
    avatar_url: u.profile?.profile_photo ?? null,
    city: u.profile?.city ?? null,
    state: u.profile?.state ?? null,
    country: u.profile?.country ?? null,
    joined_at: created ? created.toISOString() : null,
    is_email_verified: !!u.auth?.is_email_verified,
    is_phone_verified: !!u.auth?.phone?.is_verified,
  };
}

/**
 * Tell the person who raised the ticket, on both channels.
 *
 * The account is loaded apart from `buildActor` because a send prefers the
 * saved WhatsApp number over the login phone and the actor projection carries
 * neither whole.
 *
 * A website message may have no account behind it (`user_id` is null). That
 * used to return early and tell the guest nothing at all — which is backwards:
 * a guest has no in-app notification and no chat thread to come back to, so the
 * email is the ONLY thing they get. The lookup is skipped and `guest_email`
 * carries it; the WhatsApp leg records a skip for having no number, as it
 * should.
 */
/**
 * The newest agent message before index `end`, read from the end (the server's
 * ES2022 lib has no `findLast`).
 */
function lastAgentMessageBefore(messages: ITicket['messages'], end: number): ITicket['messages'][number] | undefined {
  for (let i = end - 1; i >= 0; i -= 1) {
    if (messages[i].author_role === 'AGENT') return messages[i];
  }
  return undefined;
}

/**
 * Whether the agent reply just pushed is the first one the raiser has not seen.
 * A burst of three agent messages is one ping, not three: once the raiser has
 * been told and not yet opened the thread, the next reply stays in the thread.
 */
function isFirstUnseenAgentReply(doc: ITicket): boolean {
  const earlier = lastAgentMessageBefore(doc.messages, doc.messages.length - 1);
  if (!earlier) return true;
  const seenAt = doc.user_last_read_at?.getTime() ?? 0;
  return seenAt >= new Date(earlier.created_at).getTime();
}

async function notifyTicketRaiser(event: string, doc: ITicket, entityId = String(doc._id)) {
  const user = doc.user_id
    ? await UserModel.findById(doc.user_id)
        .select('profile.first_name profile.last_name auth.email auth.phone communication.whatsapp')
        .lean()
    : null;
  const name =
    `${user?.profile?.first_name ?? ''} ${user?.profile?.last_name ?? ''}`.trim() ||
    doc.guest_name ||
    'User';
  await notifyLater({
    event,
    entityId,
    user,
    name,
    params: [name, ticketNo('ST', doc._id as Types.ObjectId), doc.subject],
    // A website message may have no account behind it, and then `guest_email`
    // is the only address there is — the WhatsApp leg has nothing at all for
    // that person, which is exactly why the email leg matters most there.
    email: (user as any)?.auth?.email || doc.guest_email || '',
  });
}

/**
 * The three ticket moments WhatsApp has no campaign for.
 *
 * Resolved, reopened and "how did we do" are the end of the conversation, and
 * the end is where a written record matters most — the person needs the
 * reference and the thread days later, not a chat bubble that has scrolled
 * away. They go straight through `sendEmail` rather than `notifyEvent`
 * because there is no WhatsApp leg to pair them with; the three that DO have
 * one still go through {@link notifyTicketRaiser}.
 *
 * Never throws: a support state change must not fail because a mailbox did.
 */
async function mailTicketRaiser(template: string, doc: ITicket, subject: string) {
  try {
    const user = doc.user_id
      ? await UserModel.findById(doc.user_id).select('profile.first_name auth.email').lean()
      : null;
    // A website message may have no account behind it, and then the guest's own
    // address is the only one there is.
    const to = (user as any)?.auth?.email || doc.guest_email || '';
    if (!to) return;
    const ticket_no = ticketNo('ST', doc._id as Types.ObjectId);
    const { appUrl } = await getUrlConfigs();
    const base = trimTrailingSlash(appUrl);
    await sendEmail({
      to,
      subject: `${subject} — ${ticket_no}`,
      template,
      category: 'support',
      vars: {
        name: (user as any)?.profile?.first_name || doc.guest_name || 'there',
        ticket_no,
        subject: doc.subject,
        ticket_url: `${base}/support/tickets?ticket=${ticket_no}`,
        feedback_url: `${base}/support/tickets?ticket=${ticket_no}&rate=1`,
      },
    });
  } catch (error) {
    logs.server.warn('supportTicket', 'mailTicketRaiser', { error, template });
  }
}

/** Whether `id` is the account that raised the ticket. */
function isRaiser(doc: ITicket, id: unknown) {
  return doc.user_id != null && String(doc.user_id) === String(id);
}

/**
 * Whether the actor speaks for support on THIS ticket. A support account that
 * raised the ticket itself is the user in that conversation — its replies sit
 * on the user's side, re-open rather than park the ticket, and stamp the
 * user's read receipt.
 */
function actsAsAgent(doc: ITicket, actorId: string, isAgent: boolean) {
  return isAgent && !isRaiser(doc, actorId);
}

/**
 * The side a message sits on. Replies the raiser wrote before `actsAsAgent`
 * decided the role on write were stored as AGENT, so the raiser's own messages
 * are read back as USER.
 */
function authorRoleOf(doc: ITicket, m: ITicketMessage): TicketAuthorRole {
  if (m.author_role === 'AGENT' && isRaiser(doc, m.author_id)) return 'USER';
  return m.author_role;
}

/** The item snapshot with its ids as strings; null for every other ticket. */
function orderItemPub(item: ITicketOrderItem | null | undefined) {
  if (!item) return null;
  return {
    order_id: String(item.order_id),
    order_no: item.order_no,
    product_id: String(item.product_id),
    variant_id: item.variant_id,
    name: item.name,
    variant_label: item.variant_label,
    image_url: item.image_url,
    qty: item.qty,
    unit_cost: item.unit_cost,
    currency_symbol: item.currency_symbol,
    brand_id: item.brand_id ? String(item.brand_id) : null,
    brand_name: item.brand_name,
    issue_type: item.issue_type,
  };
}

async function toPub(doc: ITicket) {
  const [user, assignee, authors] = await Promise.all([
    doc.user_id ? buildActor(doc.user_id) : null,
    doc.assignee_id ? buildActor(doc.assignee_id) : null,
    // One query for every author on the thread, however long it is.
    userDisplayMap(doc.messages.map((m) => String(m.author_id))),
  ]);
  return {
    id: String(doc._id),
    ticket_no: ticketNo('ST', doc._id as Types.ObjectId),
    // A website message may have no account behind it, so the guest's own
    // name and address stand in — an agent needs somebody to reply to.
    user: user ?? {
      id: doc.user_id ? String(doc.user_id) : '',
      name: doc.guest_name || 'User',
      phone: null,
      avatar_url: null,
      ...EMPTY_ACTOR_EXTRAS,
    },
    source: doc.source ?? 'APP',
    guest_email: doc.guest_email || null,
    subject: doc.subject,
    category: doc.category,
    pod_id: doc.pod_id ? String(doc.pod_id) : null,
    pod_title: doc.pod_title ?? '',
    payment_id: doc.payment_id ? String(doc.payment_id) : null,
    order_item: orderItemPub(doc.order_item),
    status: doc.status,
    priority: doc.priority,
    assignee_id: doc.assignee_id ? String(doc.assignee_id) : null,
    assignee_name: assignee?.name ?? null,
    last_message_at: doc.last_message_at?.toISOString?.() ?? '',
    resolved_at: doc.resolved_at ? doc.resolved_at.toISOString() : null,
    reopen_deadline: reopenDeadline(doc.resolved_at)?.toISOString() ?? null,
    rating: doc.rating ?? null,
    feedback_comment: doc.feedback_comment || null,
    feedback_at: doc.feedback_at?.toISOString?.() ?? null,
    user_last_read_at: doc.user_last_read_at?.toISOString?.() ?? null,
    agent_last_read_at: doc.agent_last_read_at?.toISOString?.() ?? null,
    message_count: doc.messages.length,
    messages: doc.messages.map((m) => ({
      id: String(m._id),
      author_id: String(m.author_id),
      author_role: authorRoleOf(doc, m),
      // Resolved from the account, not stored. A website ticket has no account
      // behind it — `author_id` is a placeholder minted so the message can say
      // who wrote it — so the guest's own name stands in, exactly as it does
      // for the ticket's `user` above.
      author_name: displayFrom(authors, m.author_id).name || doc.guest_name || '',
      author_photo: displayFrom(authors, m.author_id).photo || null,
      body_html: m.body_html || '',
      body_text: m.body_text || '',
      attachments: m.attachments || [],
      created_at: m.created_at?.toISOString?.() ?? '',
    })),
    created_at: doc.created_at?.toISOString?.() ?? '',
    updated_at: doc.updated_at?.toISOString?.() ?? '',
  };
}

/**
 * What a new message stores about who wrote it — the id and the role, nothing
 * else. `name` comes back alongside for the one thing that genuinely needs a
 * literal: the "resolved by …" body text, which is a statement of what
 * happened and does not change when someone renames themselves.
 */
async function actorMeta(userId: string, role: 'USER' | 'AGENT') {
  const fallbackName = role === 'AGENT' ? 'Support' : 'User';
  const display = await userDisplayOf(userId);
  return {
    author: { author_id: new Types.ObjectId(userId), author_role: role },
    name: display.name || fallbackName,
  };
}

/**
 * Who may reply: an agent always; a user only on their own ticket, and a user
 * reply re-opens a resolved/closed ticket only within the 3-day window.
 */
function assertCanReply(doc: ITicket, actorId: string, isAgent: boolean) {
  if (isAgent) return;
  if (String(doc.user_id) !== String(actorId)) {
    fail('FORBIDDEN', 'Cannot reply to another user’s ticket');
  }
  if ((doc.status === 'RESOLVED' || doc.status === 'CLOSED') && reopenExpired(doc.resolved_at)) {
    fail('BAD_USER_INPUT', REOPEN_EXPIRED_MSG);
  }
}

/** An agent reply moves an OPEN ticket to PENDING — it is waiting on the user. */
function applyAgentReplyStatus(doc: ITicket) {
  if (doc.status === 'OPEN') {
    doc.status = 'PENDING';
  }
}

/**
 * A user reply re-opens a pending/resolved/closed ticket so they can keep the
 * conversation going (Bug 3: question a resolved/closed ticket).
 */
function applyUserReplyStatus(doc: ITicket) {
  if (USER_REOPENS.has(doc.status)) {
    doc.status = 'OPEN';
    doc.resolved_at = null;
  }
}

/**
 * An EMAIL ticket's sender is holding a mail thread, maybe with no app at
 * all — so an agent's words must also reach their inbox, sent from the
 * SAME connected mailbox the message arrived in, threaded onto the same
 * conversation (see platform/mailAutomation/mailAutomation.outbound). The
 * reply is already saved: a failed send becomes a SYSTEM note on the
 * ticket rather than a thrown error, so the agent sees the truth and a
 * retry cannot double-post what they wrote.
 */
async function emailAgentReply(doc: ITicket, actorId: string, bodyText: string) {
  const { sendAgentTicketReply } = await import(
    '@modules/platform/mailAutomation/mailAutomation.outbound'
  );
  const outcome = await sendAgentTicketReply(String(doc._id), bodyText);
  if (outcome.sent) return;
  doc.messages.push({
    author_id: new Types.ObjectId(actorId),
    author_role: 'SYSTEM',
    body_html: '',
    body_text:
      `This reply was saved to the ticket but could NOT be emailed to ` +
      `${doc.guest_email || 'the sender'}: ${outcome.reason}`,
    attachments: [],
  } as any);
  doc.last_message_at = new Date();
  await doc.save();
}

/**
 * The payment a new ticket may be linked to: only one of the raiser's own. A
 * payment that is not theirs is dropped rather than refused, so an older or
 * mistaken client still opens its ticket — it just carries no link.
 */
async function ownPaymentId(userId: string, paymentId: string | null | undefined): Promise<Types.ObjectId | null> {
  if (!paymentId || !Types.ObjectId.isValid(paymentId) || !Types.ObjectId.isValid(userId)) return null;
  const own = await PaymentModel.exists({ _id: paymentId, user_id: new Types.ObjectId(userId) });
  return own ? new Types.ObjectId(paymentId) : null;
}

export const ticketService = {
  async createTicket(
    userId: string,
    input: {
      subject: string;
      category?: TicketCategory;
      body_html?: string;
      body_text: string;
      attachments?: string[];
      pod_id?: string | null;
      pod_title?: string | null;
      payment_id?: string | null;
    },
    /** Resolved by the server from the caller's own order — never client input. */
    orderItem: ITicketOrderItem | null = null
  ) {
    const subject = (input.subject || '').trim();
    const bodyText = (input.body_text || '').trim();
    if (!subject) fail('BAD_USER_INPUT', 'Subject is required');
    if (!bodyText) fail('BAD_USER_INPUT', 'Message is required');

    const meta = await actorMeta(userId, 'USER');
    const now = new Date();
    const podId = input.pod_id && Types.ObjectId.isValid(input.pod_id) ? new Types.ObjectId(input.pod_id) : null;
    const paymentId = await ownPaymentId(userId, input.payment_id);
    const doc = await TicketModel.create({
      user_id: new Types.ObjectId(userId),
      subject,
      category: input.category ?? 'GENERAL',
      pod_id: podId,
      pod_title: (input.pod_title || '').trim(),
      payment_id: paymentId,
      order_item: orderItem,
      status: 'OPEN',
      priority: 'MEDIUM',
      last_message_at: now,
      messages: [
        {
          ...meta.author,
          body_html: input.body_html || '',
          body_text: bodyText,
          attachments: input.attachments ?? [],
        },
      ],
    });

    const pub = await toPub(doc);
    emitToSupportAgents('ticket:new', pub);
    announceTicket(doc, { name: pub.user.name, phone: pub.user.phone });
    await notifyTicketRaiser('SUPPORT_TICKET_CREATED', doc);
    return pub;
  },

  /** A buyer's problem with one item of their own order, opened as an ordinary support ticket. */
  async createOrderItemTicket(userId: string, input: OrderItemTicketInput) {
    const { description, photos } = checkedIssue(input);
    const item = await ownOrderItem(userId, input);
    await assertNoOpenItemTicket(userId, item);
    return this.createTicket(
      userId,
      { subject: `${item.order_no}: ${item.name}`.slice(0, 200), body_text: description, attachments: photos },
      item
    );
  },

  async replyToTicket(
    actorId: string,
    isAgent: boolean,
    input: { ticket_id: string; body_html?: string; body_text: string; attachments?: string[] }
  ) {
    if (!Types.ObjectId.isValid(input.ticket_id)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const bodyText = (input.body_text || '').trim();
    if (!bodyText) fail('BAD_USER_INPUT', 'Reply text is required');
    const doc = await TicketModel.findById(input.ticket_id);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    assertCanReply(doc, actorId, isAgent);
    const asAgent = actsAsAgent(doc, actorId, isAgent);

    const meta = await actorMeta(actorId, asAgent ? 'AGENT' : 'USER');
    doc!.messages.push({
      ...meta.author,
      body_html: input.body_html || '',
      body_text: bodyText,
      attachments: input.attachments ?? [],
    } as any);
    doc!.last_message_at = new Date();
    if (asAgent) {
      applyAgentReplyStatus(doc);
    } else {
      applyUserReplyStatus(doc);
    }
    await doc.save();

    // The reply above is already saved; the mail send records its own outcome.
    if (asAgent && doc!.source === 'EMAIL') {
      await emailAgentReply(doc, actorId, bodyText);
    } else if (asAgent && isFirstUnseenAgentReply(doc)) {
      // An app or website ticket has no mail thread to carry the reply, so the
      // raiser is told on WhatsApp and email — keyed on the message, so every
      // reply they have not yet seen can reach them, not just the first one.
      const reply = doc!.messages.at(-1);
      await notifyTicketRaiser('SUPPORT_TICKET_UPDATED', doc, `${String(doc!._id)}:${String(reply?._id)}`);
    }

    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    return pub;
  },

  /**
   * Mark the thread read for the acting side (B12). Stamps user_last_read_at or
   * agent_last_read_at and pushes the update so the OTHER side's Sent ticks flip
   * to Seen live. Owner-or-agent only (mirrors replyToTicket's guard).
   */
  async markRead(actorId: string, isAgent: boolean, ticketId: string) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    if (!isAgent && String(doc!.user_id) !== String(actorId)) {
      fail('FORBIDDEN', 'Cannot read another user’s ticket');
    }
    const now = new Date();
    const asAgent = actsAsAgent(doc, actorId, isAgent);
    if (asAgent) doc!.agent_last_read_at = now;
    else doc!.user_last_read_at = now;
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    return pub;
  },

  async updateStatus(ticketId: string, status: TicketStatus) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    doc!.status = status;
    // Stamp/clear the resolution time that drives the 3-day reopen window.
    doc!.resolved_at = status === 'RESOLVED' || status === 'CLOSED' ? new Date() : null;
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    // RESOLVED still invites a reply; CLOSED is the end, which is the moment to
    // ask how it went rather than while the person may still be waiting on us.
    if (status === 'RESOLVED') await mailTicketRaiser('support-ticket-resolved', doc, 'Resolved');
    if (status === 'CLOSED') await mailTicketRaiser('support-feedback', doc, 'How did we do');
    return pub;
  },

  /**
   * Agent-set ticket priority (High/Medium/Low). Emits ticket:update to both the
   * agents room and the owner so the user's ticket detail + the Tickets table
   * reflect the new flag live.
   */
  async updatePriority(ticketId: string, priority: TicketPriority) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    doc!.priority = priority;
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    return pub;
  },

  async reopen(actorId: string, isAgent: boolean, ticketId: string, reason?: string | null) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    if (!isAgent && String(doc!.user_id) !== String(actorId)) {
      fail('FORBIDDEN', 'Cannot reopen another user’s ticket');
    }
    // Users may only reopen within the 3-day window; agents are unrestricted.
    if (!isAgent && (doc!.status === 'RESOLVED' || doc!.status === 'CLOSED') && reopenExpired(doc!.resolved_at)) {
      fail('BAD_USER_INPUT', REOPEN_EXPIRED_MSG);
    }
    // Log the reopen (with reason) into the thread for history.
    const meta = await actorMeta(actorId, actsAsAgent(doc, actorId, isAgent) ? 'AGENT' : 'USER');
    const trimmed = (reason || '').trim();
    doc!.messages.push({
      ...meta.author,
      body_text: trimmed ? `Re-opened this ticket. Reason: ${trimmed}` : 'Re-opened this ticket.',
      attachments: [],
    } as any);
    doc!.status = 'OPEN';
    doc!.resolved_at = null;
    doc!.last_message_at = new Date();
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    await mailTicketRaiser('support-ticket-reopened', doc, 'Reopened');
    return pub;
  },

  /**
   * Mark a ticket RESOLVED — allowed by the owner OR an agent (mirrors the
   * reopen guard). Stamps resolved_at, appends a SYSTEM timeline bubble and
   * emits the ticket update. Leaves richer status transitions to updateStatus.
   */
  async resolve(actorId: string, isAgent: boolean, ticketId: string) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    if (!isAgent && String(doc!.user_id) !== String(actorId)) {
      fail('FORBIDDEN', 'Cannot resolve another user’s ticket');
    }
    const meta = await actorMeta(actorId, isAgent ? 'AGENT' : 'USER');
    doc!.status = 'RESOLVED';
    doc!.resolved_at = new Date();
    doc!.last_message_at = new Date();
    doc!.messages.push({
      author_id: meta.author.author_id,
      author_role: 'SYSTEM',
      body_text: `Ticket marked resolved by ${meta.name}.`,
      attachments: [],
    } as any);
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    await mailTicketRaiser('support-ticket-resolved', doc, 'Resolved');
    return pub;
  },

  /**
   * Resolve a ticket on behalf of the system — a refund that landed, a claim
   * Finance closed — with a SYSTEM bubble saying why. `actorId` is the staff
   * member (or the person who started the refund) the bubble is filed under.
   * An already resolved/closed ticket only gains the bubble, so a repeat call
   * never re-mails the raiser.
   */
  async systemResolve(ticketId: string, actorId: string, bodyText: string) {
    if (!Types.ObjectId.isValid(ticketId) || !Types.ObjectId.isValid(actorId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    const wasOpen = doc.status === 'OPEN' || doc.status === 'PENDING';
    doc.messages.push({
      author_id: new Types.ObjectId(actorId),
      author_role: 'SYSTEM',
      body_text: bodyText,
      attachments: [],
    });
    doc.last_message_at = new Date();
    if (wasOpen) {
      doc.status = 'RESOLVED';
      doc.resolved_at = new Date();
    }
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc.user_id), 'ticket:update', pub);
    if (wasOpen) await mailTicketRaiser('support-ticket-resolved', doc, 'Resolved');
    return pub;
  },

  /** The raiser's OPEN or PENDING ticket about one payment, newest first — what a claim reuses. */
  async findOpenForPayment(userId: string, paymentDocId: string) {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(paymentDocId)) return null;
    const doc = await TicketModel.findOne({
      payment_id: new Types.ObjectId(paymentDocId),
      user_id: new Types.ObjectId(userId),
      status: { $in: ['OPEN', 'PENDING'] },
    }).sort({ created_at: -1 });
    return doc ? { id: String(doc._id), ticket_no: ticketNo('ST', doc._id as Types.ObjectId), status: doc.status } : null;
  },

  /** Status and number of one ticket, without building the whole thread. */
  async statusOf(ticketId: string) {
    if (!Types.ObjectId.isValid(ticketId)) return null;
    const doc = await TicketModel.findById(ticketId).select('status').lean();
    return doc ? { id: String(doc._id), ticket_no: ticketNo('ST', doc._id as Types.ObjectId), status: doc.status } : null;
  },

  /**
   * Owner-only satisfaction feedback on a resolved/closed ticket. One-time:
   * a ticket that already has a rating cannot be re-rated.
   */
  async submitFeedback(
    actorId: string,
    ticketId: string,
    input: { rating: number; comment?: string }
  ) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    if (input.rating < 1 || input.rating > 5) fail('BAD_USER_INPUT', 'Rating must be 1-5');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    if (String(doc!.user_id) !== String(actorId)) fail('FORBIDDEN', 'Not your ticket');
    if (doc!.status !== 'RESOLVED' && doc!.status !== 'CLOSED') {
      fail('BAD_USER_INPUT', 'Ticket must be resolved before feedback');
    }
    if (doc!.rating != null) fail('BAD_USER_INPUT', 'Feedback already submitted');
    doc!.rating = input.rating;
    doc!.feedback_comment = (input.comment ?? '').trim();
    doc!.feedback_at = new Date();
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    emitToSupportUser(String(doc!.user_id), 'ticket:update', pub);
    return pub;
  },

  async buildTranscript(ticketId: string): Promise<TranscriptData> {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    const no = ticketNo('ST', doc!._id as Types.ObjectId);
    const user = await buildActor(doc!.user_id);
    const userName = user?.name ?? 'User';
    const authors = await userDisplayMap(doc!.messages.map((m) => String(m.author_id)));
    const lines = doc!.messages.map((m) => {
      let who: string;
      const role = authorRoleOf(doc, m);
      if (role === 'USER') who = userName || 'You';
      else if (role === 'SYSTEM') who = 'System';
      else who = displayFrom(authors, m.author_id).name || 'Support';
      const body =
        m.body_text || (m.attachments?.length ? `[${m.attachments.length} attachment(s)]` : '');
      return { who, when: m.created_at?.toISOString?.() ?? '', body };
    });
    const phoneSuffix = user?.phone ? ` (${user.phone})` : '';
    return {
      title: 'Duncit — Support ticket transcript',
      no,
      header: [
        { label: 'Ticket', value: no },
        { label: 'Subject', value: doc!.subject || '' },
        { label: 'User', value: `${userName}${phoneSuffix}` },
        { label: 'Status', value: doc!.status },
        { label: 'Started', value: doc!.created_at?.toISOString?.() ?? '' },
        { label: 'Generated', value: new Date().toISOString() },
      ],
      lines,
    };
  },

  async transcript(ticketId: string, format: TranscriptFormat = 'TXT') {
    const data = await this.buildTranscript(ticketId);
    const { filename, text, content_base64 } = await buildTranscriptArtifact(data, format);
    return { filename, text, content_base64 };
  },

  async emailTranscript(ticketId: string, email: string, format: TranscriptFormat = 'DOCX') {
    const addr = (email || '').trim();
    if (!isEmailAddress(addr)) fail('BAD_USER_INPUT', 'A valid email is required');
    const data = await this.buildTranscript(ticketId);
    const artifact = await buildTranscriptArtifact(data, format);
    await sendHtmlEmail({
      to: addr,
      category: 'support',
      subject: `Your Duncit support ticket transcript (${data.no})`,
      html: `<p>Hi,</p><p>Your Duncit support ticket <b>${data.no}</b> transcript is attached.</p><p>— Team Duncit</p>`,
      attachments: [
        {
          filename: artifact.filename,
          content: Buffer.from(artifact.content_base64, 'base64'),
          contentType: artifact.content_type,
        },
      ],
    });
    return true;
  },

  async assign(ticketId: string, assigneeId: string | null) {
    if (!Types.ObjectId.isValid(ticketId)) fail('BAD_USER_INPUT', 'Invalid ticket_id');
    if (assigneeId && !Types.ObjectId.isValid(assigneeId)) fail('BAD_USER_INPUT', 'Invalid assignee_id');
    const doc = await TicketModel.findById(ticketId);
    if (!doc) fail('NOT_FOUND', 'Ticket not found');
    doc!.assignee_id = assigneeId ? new Types.ObjectId(assigneeId) : null;
    await doc.save();
    const pub = await toPub(doc);
    emitToSupportAgents('ticket:update', pub);
    // Clearing the assignee is nobody picking the ticket up.
    if (assigneeId) await notifyTicketRaiser('SUPPORT_TICKET_IN_PROGRESS', doc);
    return pub;
  },

  async list(
    opts: {
      status?: TicketStatus;
      assigneeId?: string;
      search?: string;
      priority_first?: TicketPriority | null;
      orderItemsOnly?: boolean | null;
    } & SupportPageOpts
  ) {
    const base: any = {};
    if (opts.status) base.status = opts.status;
    if (opts.assigneeId && Types.ObjectId.isValid(opts.assigneeId)) {
      base.assignee_id = new Types.ObjectId(opts.assigneeId);
    }
    if (opts.orderItemsOnly) base['order_item.order_id'] = { $exists: true };
    if (opts.search) base.subject = supportSearchRegex(opts.search);
    const q = withColumnFilters(base, opts, TICKET_FILTERABLE);
    const rankOrder = opts.priority_first ? PRIORITY_FIRST_ORDER[opts.priority_first] : null;
    const { docs, total, page, page_size } = rankOrder
      ? await paginateDocsRanked<ITicket>(TicketModel, q, opts, TICKET_SORTABLE, { last_message_at: -1 }, { field: 'priority', order: rankOrder })
      : await paginateDocs<ITicket>(TicketModel, q, opts, TICKET_SORTABLE, { last_message_at: -1 });
    const items = await Promise.all(docs.map(toPub));
    return { items, total, page, page_size };
  },

  async getById(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await TicketModel.findById(id);
    return doc ? toPub(doc) : null;
  },

  /** The buyer's own item tickets on one order. */
  async listMineForOrder(userId: string, orderId: string) {
    if (!Types.ObjectId.isValid(orderId)) return [];
    const docs = await TicketModel.find({
      'order_item.order_id': new Types.ObjectId(orderId),
      user_id: new Types.ObjectId(userId),
    }).sort({ created_at: -1 });
    return Promise.all(docs.map(toPub));
  },

  async listMine(userId: string) {
    const docs = await TicketModel.find({ user_id: new Types.ObjectId(userId) }).sort({
      last_message_at: -1,
    });
    return Promise.all(docs.map(toPub));
  },
};
