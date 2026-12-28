import { Types } from 'mongoose';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { TicketModel } from '@modules/support/ticket/ticket.model';
import { moveStoreTickets } from '../../storeTicket.migration';
import { StoreTicketModel } from '../../storeTicket.model';

/** Pet-store tickets leave Duncit's support queue whole: same id, number, thread and times, nothing lost on a repeat. */

const shopper = new Types.ObjectId();
const agent = new Types.ObjectId();
const at = new Date('2026-11-01T10:00:00Z');
const message = (author_role: string, author_id: Types.ObjectId, body_text: string, attachments: string[] = []) => ({ author_role, author_id, body_text, body_html: '', attachments, created_at: at });
const legacy = (over: Record<string, unknown> = {}) =>
  TicketModel.create({
    user_id: shopper,
    source: 'STORE',
    guest_name: 'Asha',
    guest_email: 'asha@x.com',
    subject: '[PET-9] Late order',
    category: 'BOOKING',
    status: 'PENDING',
    last_message_at: at,
    messages: [message('USER', shopper, 'Where is it?')],
    ...over,
  });

const seedOrder = (buyer_id: Types.ObjectId | null) =>
  ProductOrderModel.create({
    order_no: 'PET-9',
    channel: 'PET_STORE',
    payment_id: new Types.ObjectId(),
    buyer_id,
    buyer_name: 'Asha',
    buyer_email: 'asha@x.com',
    items_total: 100,
    total: 100,
    fulfilment_method: 'SHIP',
    line_items: [{ product_id: new Types.ObjectId(), name: 'Leash', qty: 1, unit_cost: 100, gross: 100 }],
  });

it('moves a ticket with its number, thread and order, and leaves other queues alone', async () => {
  const order = await seedOrder(shopper);
  const app = await legacy({ source: 'APP' });
  const old = await legacy({
    messages: [
      message('USER', shopper, 'Where is it?', ['https://cdn.test/box.jpg']),
      message('AGENT', agent, 'Checking'),
      message('AGENT', shopper, 'Thanks'),
      message('SYSTEM', agent, ''),
    ],
  });

  await expect(moveStoreTickets()).resolves.toEqual({ moved: 1 });

  const ticket = await StoreTicketModel.findById(old._id).select('+moved_from');
  expect(ticket).toMatchObject({
    ticket_no: `ST-${String(old._id).slice(-6).toUpperCase()}`,
    name: 'Asha',
    email: 'asha@x.com',
    subject: 'Late order',
    category: 'BOOKING',
    order_no: 'PET-9',
    order_verified: true,
    status: 'PENDING',
    last_message_at: at,
  });
  expect(String(ticket?.order_id)).toBe(String(order._id));
  expect(ticket?.created_at).toEqual(old.created_at);
  expect(ticket?.messages.map((m) => [m.author, m.body, m.staff_id ? String(m.staff_id) : null])).toEqual([
    ['SHOPPER', 'Where is it?\nhttps://cdn.test/box.jpg', null],
    ['STAFF', 'Checking', String(agent)],
    ['SHOPPER', 'Thanks', null],
    ['SYSTEM', '—', null],
  ]);
  expect(ticket?.moved_from).toMatchObject({ subject: '[PET-9] Late order', source: 'STORE' });
  expect((await TicketModel.find()).map((t) => String(t._id))).toEqual([String(app._id)]);
  await expect(moveStoreTickets()).resolves.toEqual({ moved: 0 });
});

it('keeps a guest’s ticket unproved, and one with no order as it was written', async () => {
  await seedOrder(null);
  const guest = await legacy({ user_id: null });
  const plain = await legacy({ subject: '[sic] or not', user_id: null });
  const bare = await legacy({ subject: 'Food question' });
  await moveStoreTickets();
  expect(await StoreTicketModel.findById(guest._id)).toMatchObject({ order_verified: false, order_no: 'PET-9' });
  expect(await StoreTicketModel.findById(plain._id)).toMatchObject({ order_no: 'sic', order_id: null, order_verified: false });
  expect(await StoreTicketModel.findById(bare._id)).toMatchObject({ order_no: '', subject: 'Food question', order_id: null });
});

it('finishes a move that stopped half way without overwriting what the store has since done', async () => {
  const old = await legacy();
  const kept = old.toObject();
  await moveStoreTickets();
  await StoreTicketModel.updateOne({ _id: old._id }, { status: 'RESOLVED' });
  await TicketModel.collection.insertOne(kept as never);

  await expect(moveStoreTickets()).resolves.toEqual({ moved: 1 });
  expect((await StoreTicketModel.findById(old._id))?.status).toBe('RESOLVED');
  expect(await TicketModel.countDocuments()).toBe(0);
});
