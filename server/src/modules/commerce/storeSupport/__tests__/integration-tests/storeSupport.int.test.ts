const alertStaff = jest.fn();
const sendEmail = jest.fn();
jest.mock('@services/notify/staffAlert', () => ({ alertStaff: (a: unknown) => alertStaff(a) }));
jest.mock('@services/email/email.service', () => ({ sendEmail: (a: unknown) => sendEmail(a) }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { TicketModel } from '@modules/support/ticket/ticket.model';
import { storeSupportResolvers } from '../../storeSupport.resolver';
import { StoreTicketModel } from '../../storeTicket.model';

/**
 * The pet store's support desk, through its resolvers: a shopper reads and
 * answers only what is theirs, a guest only with the order's key, the store's
 * team everything, and Duncit's own support roles nothing.
 */

const { Query: Q, Mutation: M } = storeSupportResolvers;
const KEY = 'guest-access-key-1234567890';
const buyerId = new Types.ObjectId();
const staffId = new Types.ObjectId();
const as = (id: Types.ObjectId | null, ...roles: string[]) =>
  ({ user: id ? { id: String(id), email: 'x@x.com', roles } : null }) as unknown as GraphQLContext;
const guest = as(null);
const buyer = as(buyerId);
const stranger = as(new Types.ObjectId());
const staff = as(staffId, 'ECOMM_STORE_MANAGER');
const supportAgent = as(new Types.ObjectId(), 'SUPPORT_MANAGER');

let seq = 0;
const seedOrder = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return ProductOrderModel.create({
    order_no: `PET-T${seq}`,
    channel: 'PET_STORE',
    payment_id: new Types.ObjectId(),
    buyer_id: buyerId,
    buyer_name: 'Buyer',
    buyer_email: 'buyer@x.com',
    items_total: 100,
    total: 100,
    fulfilment_method: 'SHIP',
    access_key: KEY,
    line_items: [{ product_id: new Types.ObjectId(), name: 'Leash', qty: 1, unit_cost: 100, gross: 100 }],
    ...over,
  });
};
const input = { name: 'Asha Rao', email: 'Asha@X.com', phone: ' 98765 ', subject: ' Late parcel ', category: 'BOOKING', message: ' Where is it? ' };
const raise = async (ctx: GraphQLContext, over: Record<string, unknown> = {}) => {
  const { ticket_no } = await M.storeCreateSupportTicket(null, { input: { ...input, ...over } }, ctx);
  const ticket = await StoreTicketModel.findOne({ ticket_no });
  return ticket!;
};
const idOf = (ticket: { _id: unknown }) => String(ticket._id);
const mails = () => sendEmail.mock.calls.map(([mail]) => mail);

beforeEach(() => {
  sendEmail.mockResolvedValue(undefined);
});

describe('raising a ticket', () => {
  it('keeps it in the store’s own queue, tells the store team and confirms to the shopper', async () => {
    const order = await seedOrder();
    const ticket = await raise(buyer, { order_no: ` ${order.order_no} ` });

    expect(ticket.ticket_no).toMatch(/^SST-\d+$/);
    expect(ticket).toMatchObject({ name: 'Asha Rao', email: 'asha@x.com', phone: '98765', subject: 'Late parcel', category: 'BOOKING', status: 'OPEN', order_no: order.order_no, order_verified: true });
    expect(String(ticket.order_id)).toBe(String(order._id));
    expect(ticket.messages.map((m) => [m.author, m.body])).toEqual([['SHOPPER', 'Where is it?']]);
    expect(await TicketModel.countDocuments()).toBe(0);
    expect(alertStaff).toHaveBeenCalledWith({
      desk: 'STORE',
      title: `New store ticket ${ticket.ticket_no}`,
      lines: ['Subject: Late parcel', `Order: ${order.order_no}`, 'From: Asha Rao, asha@x.com, 98765', 'Where is it?'],
    });
    expect(mails()).toEqual([
      expect.objectContaining({
        to: 'asha@x.com',
        template: 'store-ticket-received',
        vars: expect.objectContaining({ name: 'Asha', order_no: order.order_no, ticket_url: expect.stringContaining(`/account/orders/${order.order_no}`) }),
      }),
    ]);
  });

  it('files a guest’s message with no order, and links the email to the Contact page', async () => {
    const ticket = await raise(guest, { name: ' ', phone: null, category: 'NOT_ONE' });
    expect(ticket).toMatchObject({ user_id: null, name: 'Store shopper', phone: '', category: 'GENERAL', order_no: '', order_id: null, order_verified: false });
    expect(alertStaff.mock.calls[0][0].lines).toEqual(expect.arrayContaining(['Order: not given', 'From: Store shopper, asha@x.com']));
    expect(mails()[0].vars).toMatchObject({ order_no: '—', ticket_url: expect.stringMatching(/\/contact$/) });
  });

  it('uses the account the email belongs to, and its name when none was typed', async () => {
    const user = await UserModel.create({ auth: { email: 'asha@x.com' }, profile: { first_name: 'Asha', last_name: 'Rao' } } as never);
    const ticket = await raise(guest, { name: '' });
    expect(String(ticket.user_id)).toBe(String(user._id));
    expect(ticket.name).toBe('Asha Rao');
    expect(mails()[0].vars.ticket_url).toMatch(/\/account\/support$/);
  });

  it('proves a guest order by its key, and otherwise only notes the number for the team', async () => {
    const order = await seedOrder({ buyer_id: null });
    expect(await raise(guest, { order_no: order.order_no, access_key: KEY })).toMatchObject({ order_verified: true });
    expect(mails()[0].vars.ticket_url).toContain(`key=${KEY}`);

    const unproved = await raise(guest, { order_no: order.order_no, access_key: 'wrong' });
    expect(unproved).toMatchObject({ order_verified: false, order_id: order._id });
    expect(mails()[1].vars.ticket_url).not.toContain('key=');
    expect(await raise(buyer, { order_no: order.order_no })).toMatchObject({ order_verified: false });
    expect(await raise(guest, { order_no: 'NOPE' })).toMatchObject({ order_no: 'NOPE', order_id: null });
  });

  it.each([
    ['email', 'nope', 'Enter a valid email address'],
    ['subject', '  ', 'Subject is required'],
    ['message', '  ', 'Message is required'],
    ['message', 'x'.repeat(5001), 'Keep the message within 5000 characters'],
  ])('refuses a bad %s and saves nothing', async (field, value, error) => {
    await expect(raise(guest, { [field]: value })).rejects.toThrow(error);
    expect(await StoreTicketModel.countDocuments()).toBe(0);
    expect(alertStaff).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('keeps the ticket when the confirmation email cannot be sent', async () => {
    sendEmail.mockRejectedValue(new Error('mailbox down'));
    expect((await raise(guest)).status).toBe('OPEN');
  });
});

describe('the shopper’s own tickets', () => {
  // The buyer's account does not exist in the database, so the ticket is tied to it here.
  const mine = async (over: Record<string, unknown> = {}) => {
    const ticket = await raise(buyer, over);
    ticket.user_id = buyerId;
    return ticket.save();
  };

  it('lists only theirs, latest activity first, without staff names', async () => {
    const first = await mine();
    const second = await mine();
    await raise(guest);
    await M.storeAnswerSupportTicket(null, { id: idOf(first), message: 'On its way' }, staff);

    const list = await Q.storeMySupportTickets(null, {}, buyer);
    expect(list.map((t) => t.ticket_no)).toEqual([first.ticket_no, second.ticket_no]);
    expect(list[0]).toMatchObject({ status: 'PENDING', can_reply: true });
    expect(Object.keys(list[0].messages[1]).sort()).toEqual(['author', 'body', 'created_at', 'id']);
    expect(() => Q.storeMySupportTickets(null, {}, guest)).toThrow();
  });

  it('shows an order’s proved tickets to its buyer, and to a guest with its key', async () => {
    const own = await seedOrder();
    const ticket = await raise(buyer, { order_no: own.order_no });
    await raise(guest, { order_no: own.order_no });
    expect((await Q.storeOrderSupportTickets(null, { order_no: own.order_no }, buyer)).map((t) => t.ticket_no)).toEqual([ticket.ticket_no]);

    const guestOrder = await seedOrder({ buyer_id: null });
    await raise(guest, { order_no: guestOrder.order_no, access_key: KEY });
    expect(await Q.storeOrderSupportTickets(null, { order_no: guestOrder.order_no, access_key: KEY }, guest)).toHaveLength(1);

    for (const [ctx, args] of [
      [stranger, { order_no: own.order_no }],
      [guest, { order_no: own.order_no, access_key: KEY }],
      [guest, { order_no: guestOrder.order_no }],
      [buyer, { order_no: 'NOPE' }],
    ] as const) {
      await expect(Q.storeOrderSupportTickets(null, args, ctx)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
  });

  it('a reply reopens a resolved ticket and tells the team; a closed one refuses it', async () => {
    const ticket = await mine();
    const id = idOf(ticket);
    await M.storeSetSupportTicketStatus(null, { id, status: 'RESOLVED' }, staff);
    alertStaff.mockClear();

    const out = await M.storeReplySupportTicket(null, { id, message: ' Still missing ' }, buyer);
    expect(out).toMatchObject({ status: 'OPEN', can_reply: true });
    expect(out.messages[1]).toMatchObject({ author: 'SHOPPER', body: 'Still missing' });
    expect(alertStaff.mock.calls[0][0].title).toBe(`Reply on store ticket ${ticket.ticket_no}`);

    await M.storeSetSupportTicketStatus(null, { id, status: 'CLOSED' }, staff);
    await expect(M.storeReplySupportTicket(null, { id, message: 'Hello?' }, buyer)).rejects.toThrow('This ticket is closed');
    expect((await Q.storeMySupportTickets(null, {}, buyer))[0].can_reply).toBe(false);
  });

  it('lets a guest reply with the order’s key, and nobody without a claim', async () => {
    const order = await seedOrder({ buyer_id: null });
    const id = idOf(await raise(guest, { order_no: order.order_no, access_key: KEY }));
    expect((await M.storeReplySupportTicket(null, { id, message: 'Any news?', access_key: KEY }, guest)).messages).toHaveLength(2);

    const loose = idOf(await raise(guest));
    for (const [ctx, args] of [
      [guest, { id }],
      [stranger, { id }],
      [guest, { id: loose }],
      [stranger, { id: 'not-an-id' }],
    ] as const) {
      await expect(M.storeReplySupportTicket(null, { ...args, message: 'x' }, ctx)).rejects.toThrow('Ticket not found');
    }
    await ProductOrderModel.deleteOne({ _id: order._id });
    await expect(M.storeReplySupportTicket(null, { id, message: 'x', access_key: KEY }, guest)).rejects.toThrow('Ticket not found');
  });
});

describe('the store team’s inbox', () => {
  it('is closed to everyone but the store’s own operators', () => {
    const id = String(new Types.ObjectId());
    for (const ctx of [guest, buyer, supportAgent]) {
      expect(() => Q.storeSupportTicketsTable(null, {}, ctx)).toThrow();
      expect(() => Q.storeSupportTicket(null, { id }, ctx)).toThrow();
      expect(() => Q.storeSupportTicketsForOrder(null, { order_id: id }, ctx)).toThrow();
      expect(() => M.storeAnswerSupportTicket(null, { id, message: 'x' }, ctx)).toThrow();
      expect(() => M.storeSetSupportTicketStatus(null, { id, status: 'CLOSED' }, ctx)).toThrow();
    }
  });

  it('searches and filters the table', async () => {
    const order = await seedOrder();
    const about = await raise(buyer, { order_no: order.order_no });
    await raise(guest, { subject: 'Food question' });
    const found = await Q.storeSupportTicketsTable(null, { query: { search: order.order_no } as never }, staff);
    expect(found).toMatchObject({ total: 1, page: 1 });
    expect(found.rows[0]).toMatchObject({ ticket_no: about.ticket_no, order_id: String(order._id), order_verified: true, is_guest: true });
    expect((await Q.storeSupportTicketsTable(null, {}, staff)).total).toBe(2);
  });

  it('answers as a named person, emails the reply, and waits on the shopper', async () => {
    await UserModel.create({ _id: staffId, auth: { email: 'neha@x.com' }, profile: { first_name: 'Neha', last_name: 'S' } } as never);
    const id = idOf(await raise(guest));
    sendEmail.mockClear();

    const out = await M.storeAnswerSupportTicket(null, { id, message: ' Tomorrow ' }, staff);
    expect(out.status).toBe('PENDING');
    expect(out.messages.map((m) => [m.author, m.staff_name, m.body])).toEqual([
      ['SHOPPER', '', 'Where is it?'],
      ['STAFF', 'Neha S', 'Tomorrow'],
    ]);
    expect(mails()).toEqual([expect.objectContaining({ to: 'asha@x.com', template: 'store-ticket-reply', vars: expect.objectContaining({ message: 'Tomorrow' }) })]);

    await M.storeSetSupportTicketStatus(null, { id, status: 'RESOLVED' }, staff);
    expect((await M.storeAnswerSupportTicket(null, { id, message: 'One more thing' }, staff)).status).toBe('RESOLVED');
    await M.storeSetSupportTicketStatus(null, { id, status: 'CLOSED' }, staff);
    await expect(M.storeAnswerSupportTicket(null, { id, message: 'x' }, staff)).rejects.toThrow('Reopen it to reply');
  });

  it('tells the shopper once that it is settled', async () => {
    const id = idOf(await raise(guest));
    sendEmail.mockClear();
    const set = (status: string) => M.storeSetSupportTicketStatus(null, { id, status: status as never }, staff);
    await set('OPEN');
    await set('PENDING');
    expect(sendEmail).not.toHaveBeenCalled();
    await set('RESOLVED');
    await set('CLOSED');
    expect(mails().map((mail) => mail.template)).toEqual(['store-ticket-resolved']);
    await expect(set('LOST')).rejects.toThrow('Unknown ticket status');
    expect((await Q.storeSupportTicket(null, { id }, staff)).status).toBe('CLOSED');
  });

  it('lists every ticket naming an order, proved or not, and refuses a malformed id', async () => {
    const order = await seedOrder();
    await raise(buyer, { order_no: order.order_no });
    await raise(guest, { order_no: order.order_no });
    await raise(guest);
    const list = await Q.storeSupportTicketsForOrder(null, { order_id: String(order._id) }, staff);
    expect(list.map((t) => t.order_verified).sort()).toEqual([false, true]);
    await expect(Q.storeSupportTicketsForOrder(null, { order_id: 'bad' }, staff)).rejects.toThrow('Order not found');
  });
});
