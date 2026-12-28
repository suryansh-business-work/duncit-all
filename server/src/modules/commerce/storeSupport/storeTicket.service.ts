import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import { badInput, notFound, scalarText, toObjectId } from '@modules/commerce/store/store.shared';
import { alertStaff } from '@services/notify/staffAlert';
import { isEmailAddress } from '@utils/email';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { mailShopper } from './storeTicket.email';
import {
  STORE_TICKET_CATEGORIES,
  STORE_TICKET_STATUSES,
  StoreTicketModel,
  type IStoreTicket,
  type StoreTicketCategory,
  type StoreTicketStatus,
} from './storeTicket.model';
import { claimedOrder, type OrderClaim } from './storeTicket.order';

export interface StoreTicketInput {
  name: string;
  email: string;
  phone?: string | null;
  subject: string;
  category?: string | null;
  message: string;
  order_no?: string | null;
  /** A guest's key to the order, from their order link. */
  access_key?: string | null;
}

const MESSAGE_MAX = 5000;

const TABLE: TableEntityConfig = {
  searchFields: ['ticket_no', 'name', 'email', 'phone', 'order_no', 'subject'],
  sortFields: {
    ticket_no: 'ticket_no',
    name: 'name',
    order_no: 'order_no',
    subject: 'subject',
    category: 'category',
    status: 'status',
    last_message_at: 'last_message_at',
    created_at: 'created_at',
  },
  filterFields: {
    order_no: { type: 'string' },
    subject: { type: 'string' },
    category: { type: 'enum' },
    status: { type: 'enum' },
    last_message_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { last_message_at: -1, _id: -1 },
};

const clean = (value: unknown, max: number) => scalarText(value).trim().slice(0, max);

function messageText(value: unknown): string {
  const text = scalarText(value).trim();
  if (!text) badInput('Message is required');
  if (text.length > MESSAGE_MAX) badInput(`Keep the message within ${MESSAGE_MAX} characters`);
  return text;
}

const isSettled = (status: StoreTicketStatus) => status === 'RESOLVED' || status === 'CLOSED';

/** What the shopper reads: never who on the team answered. */
const toShopper = (ticket: IStoreTicket) => ({
  id: String(ticket._id),
  ticket_no: ticket.ticket_no,
  order_no: ticket.order_no,
  subject: ticket.subject,
  category: ticket.category,
  status: ticket.status,
  can_reply: ticket.status !== 'CLOSED',
  messages: ticket.messages.map((m) => ({ id: String(m._id), author: m.author, body: m.body, created_at: m.created_at.toISOString() })),
  last_message_at: ticket.last_message_at.toISOString(),
  created_at: ticket.created_at.toISOString(),
});

/** What the store's team reads. */
async function toStaff(tickets: IStoreTicket[]) {
  const staff = await userDisplayMap(tickets.flatMap((ticket) => ticket.messages.map((m) => String(m.staff_id ?? ''))).filter(Boolean));
  return tickets.map((ticket) => ({
    ...toShopper(ticket),
    messages: ticket.messages.map((m) => ({
      id: String(m._id),
      author: m.author,
      staff_name: m.staff_id ? displayFrom(staff, m.staff_id).name : '',
      body: m.body,
      created_at: m.created_at.toISOString(),
    })),
    name: ticket.name,
    email: ticket.email,
    phone: ticket.phone,
    is_guest: !ticket.user_id,
    order_id: ticket.order_id ? String(ticket.order_id) : null,
    order_verified: ticket.order_verified,
  }));
}

const toStaffOne = async (ticket: IStoreTicket) => (await toStaff([ticket]))[0];

async function byId(id: string): Promise<IStoreTicket> {
  const ticket = await StoreTicketModel.findById(toObjectId(id));
  if (!ticket) notFound('Ticket not found');
  return ticket;
}

/** The account behind a ticket: the signed-in one, else the one the email belongs to. */
const accountFor = (userId: string | null, email: string) =>
  UserModel.findOne(userId ? { _id: toObjectId(userId) } : { 'auth.email': email })
    .select('profile.first_name profile.last_name')
    .lean();

const tellTeam = (title: string, ticket: IStoreTicket, message: string): Promise<void> =>
  alertStaff({
    desk: 'STORE',
    title: `${title} ${ticket.ticket_no}`,
    lines: [
      `Subject: ${ticket.subject}`,
      `Order: ${ticket.order_no || 'not given'}`,
      `From: ${[ticket.name, ticket.email, ticket.phone].filter(Boolean).join(', ')}`,
      message.slice(0, 500),
    ],
  });

/** The pet store's support desk: raised on the storefront, answered in the ecomm portal. */
export const storeTicketService = {
  async create(userId: string | null, input: StoreTicketInput): Promise<{ ticket_no: string }> {
    const email = clean(input.email, 254).toLowerCase();
    const subject = clean(input.subject, 160);
    if (!isEmailAddress(email)) badInput('Enter a valid email address');
    if (!subject) badInput('Subject is required');
    const message = messageText(input.message);
    const orderNo = clean(input.order_no, 40);
    const [account, order] = await Promise.all([
      accountFor(userId, email),
      orderNo ? claimedOrder(orderNo, { userId, accessKey: input.access_key }) : null,
    ]);
    const accountName = [account?.profile?.first_name, account?.profile?.last_name].filter(Boolean).join(' ');
    const category = input.category as StoreTicketCategory;
    const ticket = await StoreTicketModel.create({
      user_id: account?._id ?? null,
      name: clean(input.name, 120) || accountName || 'Store shopper',
      email,
      phone: clean(input.phone, 24),
      subject,
      category: STORE_TICKET_CATEGORIES.includes(category) ? category : 'GENERAL',
      order_no: orderNo,
      order_id: order?.id ?? null,
      order_verified: order?.owned ?? false,
      messages: [{ author: 'SHOPPER', body: message }],
    });
    await Promise.all([tellTeam('New store ticket', ticket, message), mailShopper('store-ticket-received', ticket, message)]);
    return { ticket_no: ticket.ticket_no };
  },

  async mine(userId: string) {
    const tickets = await StoreTicketModel.find({ user_id: new Types.ObjectId(userId) }).sort({ last_message_at: -1 }).limit(100);
    return tickets.map(toShopper);
  },

  /** The tickets on one order, for whoever may open that order. */
  async forBuyerOrder(orderNo: string, claim: OrderClaim) {
    const order = await claimedOrder(orderNo.trim(), claim);
    if (!order?.owned) notFound('Order not found');
    const tickets = await StoreTicketModel.find({ order_id: order.id, order_verified: true }).sort({ created_at: -1 });
    return tickets.map(toShopper);
  },

  /** A shopper's answer puts the ticket back in front of the team. */
  async replyAsShopper(claim: OrderClaim, id: string, body: string) {
    const ticket = await byId(id);
    const isRaiser = ticket.user_id !== null && String(ticket.user_id) === claim.userId;
    const holdsOrder = ticket.order_verified && (await claimedOrder(ticket.order_no, claim))?.owned;
    if (!isRaiser && !holdsOrder) notFound('Ticket not found');
    if (ticket.status === 'CLOSED') badInput('This ticket is closed. Please raise a new one.');
    const message = messageText(body);
    ticket.messages.push({ author: 'SHOPPER', body: message });
    ticket.status = 'OPEN';
    ticket.last_message_at = new Date();
    await ticket.save();
    await tellTeam('Reply on store ticket', ticket, message);
    return toShopper(ticket);
  },

  async table(query?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IStoreTicket>(StoreTicketModel, {}, query, TABLE);
    return { rows: await toStaff(docs), total, page, page_size };
  },

  async get(id: string) {
    return toStaffOne(await byId(id));
  },

  /** Every ticket naming this order, proved or not, for the team's order page. */
  async forOrder(orderId: string) {
    // A malformed id must not read as "no order", which would match every ticket without one.
    const order_id = toObjectId(orderId) ?? notFound('Order not found');
    return toStaff(await StoreTicketModel.find({ order_id }).sort({ created_at: -1 }));
  },

  async replyAsStaff(staffId: string, id: string, body: string) {
    const ticket = await byId(id);
    if (ticket.status === 'CLOSED') badInput('This ticket is closed. Reopen it to reply.');
    const message = messageText(body);
    ticket.messages.push({ author: 'STAFF', staff_id: new Types.ObjectId(staffId), body: message });
    if (ticket.status === 'OPEN') ticket.status = 'PENDING';
    ticket.last_message_at = new Date();
    await ticket.save();
    await mailShopper('store-ticket-reply', ticket, message);
    return toStaffOne(ticket);
  },

  async setStatus(staffId: string, id: string, status: StoreTicketStatus) {
    if (!STORE_TICKET_STATUSES.includes(status)) badInput('Unknown ticket status');
    const ticket = await byId(id);
    const before = ticket.status;
    if (before === status) return toStaffOne(ticket);
    ticket.status = status;
    await ticket.save();
    logs.server.info('store-support', 'setStatus', { ticket_no: ticket.ticket_no, staffId, before, status });
    // Told once, when it is settled: RESOLVED then CLOSED is one ending, not two.
    if (isSettled(status) && !isSettled(before)) await mailShopper('store-ticket-resolved', ticket, ticket.subject);
    return toStaffOne(ticket);
  },
};
