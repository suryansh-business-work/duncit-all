/**
 * A buyer's problem with one item of their own pod-shop order, against a real
 * database: only their own line can be reported, one ticket stays open per
 * line, and the desk reads the item, the brand and the order as it stands.
 */
jest.mock('@services/email/email.service', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
  sendHtmlEmail: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@services/notify/notify.service', () => ({ notifyLater: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { enableSupport } from '@test/feature-flags';
import { makeContext } from '@test/harness';
import { TicketModel } from '../../ticket.model';
import { checkedIssue, ticketOrderSummary, type OrderItemTicketInput } from '../../ticket.orderItem';
import { ticketResolvers } from '../../ticket.resolver';
import { ticketService } from '../../ticket.service';

const PHOTO = 'https://ik.imagekit.io/duncit/support/tickets/crack.jpg';
let seq = 0;

const member = async (first = 'Asha') => {
  const user = await UserModel.create({
    auth: { email: `${first.toLowerCase()}-${new Types.ObjectId().toString()}@x.com` },
    profile: { first_name: first },
  });
  return String(user._id);
};

/** A delivered pod-shop order with one brand line (with a variant) and one Duncit line. */
const orderOf = async (buyerId: string, over: Record<string, unknown> = {}) => {
  const brand = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(), brand_name: 'Acme' });
  seq += 1;
  const order = await ProductOrderModel.create({
    order_no: `ord_item_${seq}`,
    payment_id: new Types.ObjectId(),
    buyer_id: new Types.ObjectId(buyerId),
    buyer_name: 'Asha',
    buyer_email: 'asha@x.com',
    items_total: 700,
    total: 700,
    channel: 'POD_SHOP',
    fulfilment_method: 'SHIP',
    fulfilment_status: 'DELIVERED',
    line_items: [
      {
        product_id: new Types.ObjectId(),
        variant_id: 'v1',
        variant_label: 'Large',
        brand_id: brand._id,
        name: 'Bowl',
        qty: 2,
        unit_cost: 300,
        gross: 600,
      },
      { product_id: new Types.ObjectId(), name: 'Rope', qty: 1, unit_cost: 100, gross: 100 },
    ],
    ...over,
  });
  return { order, brand };
};

type Order = Awaited<ReturnType<typeof orderOf>>['order'];

const inputFor = (order: Order, over: Partial<OrderItemTicketInput> = {}, line = 0): OrderItemTicketInput => ({
  order_id: String(order._id),
  product_id: String(order.line_items[line].product_id),
  variant_id: order.line_items[line].variant_id,
  issue_type: 'DAMAGED',
  description: 'Cracked when it arrived',
  photos: [PHOTO],
  ...over,
});

const mutation = ticketResolvers.Mutation as any;
const query = ticketResolvers.Query as any;

describe('checkedIssue', () => {
  it('trims the description and keeps the photos', () => {
    expect(checkedIssue({ description: '  Cracked on arrival  ', photos: [PHOTO] })).toEqual({
      description: 'Cracked on arrival',
      photos: [PHOTO],
    });
  });

  it.each([
    ['a short description', { description: '  short  ', photos: [PHOTO] }, /at least 10 characters/],
    ['a long description', { description: 'x'.repeat(2001), photos: [PHOTO] }, /within 2000 characters/],
    ['no photo', { description: 'Cracked on arrival', photos: [] }, /at least one photo/],
    ['six photos', { description: 'Cracked on arrival', photos: Array(6).fill(PHOTO) }, /at most 5 photos/],
    ['an insecure link', { description: 'Cracked on arrival', photos: ['http://x.com/a.jpg'] }, /uploaded https link/],
    ['a value that is no link', { description: 'Cracked on arrival', photos: ['crack.jpg'] }, /uploaded https link/],
  ])('refuses %s', (_name, input, message) => {
    expect(() => checkedIssue(input)).toThrow(message);
  });
});

describe('createOrderItemTicket', () => {
  it('opens a ticket holding the item, its brand and the photos', async () => {
    const asha = await member();
    const { order, brand } = await orderOf(asha);
    const ticket = await ticketService.createOrderItemTicket(asha, inputFor(order));

    expect(ticket).toMatchObject({
      subject: `${order.order_no}: Bowl`,
      category: 'GENERAL',
      status: 'OPEN',
      order_item: {
        order_id: String(order._id),
        order_no: order.order_no,
        variant_id: 'v1',
        name: 'Bowl',
        variant_label: 'Large',
        qty: 2,
        unit_cost: 300,
        brand_id: String(brand._id),
        brand_name: 'Acme',
        issue_type: 'DAMAGED',
      },
    });
    expect(ticket.messages[0]).toMatchObject({ body_text: 'Cracked when it arrived', attachments: [PHOTO] });
  });

  it('reports a line with no brand and no variant, even with none sent', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    const ticket = await ticketService.createOrderItemTicket(asha, inputFor(order, { variant_id: null }, 1));
    expect(ticket.order_item).toMatchObject({ name: 'Rope', variant_id: '', brand_id: null, brand_name: '' });
  });

  it('keeps the brand id when the brand record is gone', async () => {
    const asha = await member();
    const { order, brand } = await orderOf(asha);
    await EcommBrandModel.deleteOne({ _id: brand._id });
    const ticket = await ticketService.createOrderItemTicket(asha, inputFor(order));
    expect(ticket.order_item).toMatchObject({ brand_id: String(brand._id), brand_name: '' });
  });

  it('is "not found" for someone else’s order, a pet-store order and a bad id', async () => {
    const [asha, ravi] = await Promise.all([member(), member('Ravi')]);
    const { order: ravis } = await orderOf(ravi);
    const { order: store } = await orderOf(asha, { channel: 'PET_STORE' });

    for (const input of [inputFor(ravis), inputFor(store), inputFor(ravis, { order_id: 'nope' })]) {
      await expect(ticketService.createOrderItemTicket(asha, input)).rejects.toThrow('Order not found');
    }
    expect(await TicketModel.countDocuments()).toBe(0);
  });

  it.each([
    ['cancelled by date', { cancelled_at: new Date() }],
    ['cancelled by status', { fulfilment_status: 'CANCELLED' }],
  ])('refuses an order %s', async (_name, over) => {
    const asha = await member();
    const { order } = await orderOf(asha, over);
    await expect(ticketService.createOrderItemTicket(asha, inputFor(order))).rejects.toThrow(/was cancelled/);
  });

  it('refuses an item or variant that is not on the order', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    for (const over of [{ product_id: String(new Types.ObjectId()) }, { variant_id: 'v9' }]) {
      await expect(ticketService.createOrderItemTicket(asha, inputFor(order, over))).rejects.toThrow(
        'That item is not on this order'
      );
    }
  });

  it('allows one open ticket per item, and another once it is resolved', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    const first = await ticketService.createOrderItemTicket(asha, inputFor(order));

    await expect(ticketService.createOrderItemTicket(asha, inputFor(order))).rejects.toThrow(
      `You already have an open ticket (${first.ticket_no}) for this item`
    );
    await expect(ticketService.createOrderItemTicket(asha, inputFor(order, {}, 1))).resolves.toMatchObject({
      status: 'OPEN',
    });

    await TicketModel.updateOne({ _id: first.id }, { $set: { status: 'RESOLVED' } });
    await expect(ticketService.createOrderItemTicket(asha, inputFor(order))).resolves.toMatchObject({ status: 'OPEN' });
  });
});

describe('reading item tickets', () => {
  it('lists only item tickets when asked, filtered by the item columns', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    const item = await ticketService.createOrderItemTicket(asha, inputFor(order));
    const plain = await ticketService.createTicket(asha, { subject: 'Hi', body_text: 'A question' });
    expect(plain.order_item).toBeNull();

    const ids = async (opts: Parameters<typeof ticketService.list>[0]) =>
      (await ticketService.list(opts)).items.map((row) => row.id);

    expect(await ids({})).toHaveLength(2);
    expect(await ids({ orderItemsOnly: true })).toEqual([item.id]);
    for (const [field, value] of [
      ['order_no', order.order_no],
      ['item_name', 'Bowl'],
      ['brand_name', 'Acme'],
    ]) {
      expect(await ids({ filters: [{ field, op: 'contains', value }] })).toEqual([item.id]);
    }
    expect(await ids({ filters: [{ field: 'issue_type', op: 'in', values: ['DAMAGED'] }] })).toEqual([item.id]);
    expect(await ids({ filters: [{ field: 'issue_type', op: 'in', values: ['OTHER'] }] })).toEqual([]);
  });

  it('gives a buyer their own tickets on one order, through the query', async () => {
    const [asha, ravi] = await Promise.all([member(), member('Ravi')]);
    const { order } = await orderOf(asha);
    const ticket = await ticketService.createOrderItemTicket(asha, inputFor(order));
    const args = { order_id: String(order._id) };

    const mine = await query.myOrderItemTickets({}, args, makeContext({ id: asha, roles: ['USER'] } as never));
    expect(mine.map((row: { id: string }) => row.id)).toEqual([ticket.id]);
    await expect(ticketService.listMineForOrder(ravi, args.order_id)).resolves.toEqual([]);
    await expect(ticketService.listMineForOrder(asha, 'nope')).resolves.toEqual([]);
    expect(() => query.myOrderItemTickets({}, args, makeContext(null))).toThrow(/not authenticated/i);
  });

  it('passes the item-only switch from the desk’s tickets query', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    await ticketService.createOrderItemTicket(asha, inputFor(order));
    await ticketService.createTicket(asha, { subject: 'Hi', body_text: 'A question' });

    const page = await query.tickets({}, { order_items_only: true }, makeContext({ roles: ['SUPPORT_USER'] } as never));
    expect(page.items).toHaveLength(1);
  });

  it('summarises the order as it stands now', async () => {
    const asha = await member();
    const delivered = new Date('2026-12-20T10:00:00.000Z');
    const { order } = await orderOf(asha, {
      payment_ref: 'pay_123',
      delivered_at: delivered,
      shiprocket: { awb: 'AWB9', courier_name: 'BlueDart' },
    });
    const field = ticketResolvers.TicketOrderItem.order;

    await expect(field({ order_id: String(order._id) })).resolves.toMatchObject({
      fulfilment_status: 'DELIVERED',
      fulfilment_method: 'SHIP',
      total: 700,
      payment_ref: 'pay_123',
      courier_name: 'BlueDart',
      awb: 'AWB9',
      placed_at: order.created_at.toISOString(),
      delivered_at: delivered.toISOString(),
    });
  });

  it('summarises an order with no parcel yet, and answers null once it is gone', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    await ProductOrderModel.collection.updateOne({ _id: order._id }, { $unset: { shiprocket: '', payment_ref: '', delivered_at: '' } });

    await expect(ticketOrderSummary(String(order._id))).resolves.toMatchObject({
      payment_ref: '',
      courier_name: '',
      awb: '',
      delivered_at: null,
    });
    await expect(ticketOrderSummary(String(new Types.ObjectId()))).resolves.toBeNull();
  });
});

describe('the createOrderItemTicket mutation', () => {
  it('needs a signed-in member and new tickets switched on', async () => {
    const asha = await member();
    const { order } = await orderOf(asha);
    const args = { input: inputFor(order) };
    const buyer = makeContext({ id: asha, roles: ['USER'] } as never);

    await expect(mutation.createOrderItemTicket({}, args, makeContext(null))).rejects.toThrow(/not authenticated/i);
    await expect(mutation.createOrderItemTicket({}, args, buyer)).rejects.toMatchObject({
      extensions: { code: 'FEATURE_DISABLED' },
    });

    await enableSupport();
    await expect(mutation.createOrderItemTicket({}, args, buyer)).resolves.toMatchObject({ status: 'OPEN' });
  });
});
