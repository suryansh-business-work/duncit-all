/**
 * Kitchen tickets and the venue's one Orders board, against the in-memory
 * database: a send prints one ticket per station for the lines not sent yet
 * and never twice, a ticket only moves forward, and the board shows the
 * guests' paid QR orders (read only) beside the counter's tickets.
 */
import { Types } from 'mongoose';
import { pairDevice, refusal, seedFoodOrder, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueFoodOrderModel, type FoodOrderStatus, type FoodPaymentStatus } from '@modules/venues/venueFood/venueFoodOrder.model';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { VenueKotModel } from '../../venueKot.model';
import { Mutation, Query, counter, initPosModels, makePosVenue, makeTill, managerApproval, op, ringUp, type PosVenue, type Till } from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

const send = (till: Till, orderId: string, opId = op('kot')) =>
  Mutation.sendVenuePosKot({}, { input: { order_id: orderId, client_op_id: opId }, deviceSession: till.session }, counter());

const move = (kotId: string, status: string, session: string | null) => Mutation.setVenueKotStatus({}, { kot_id: kotId, status, deviceSession: session }, counter());

const MINUTE = 60_000;

describe('the bill’s note for the kitchen', () => {
  it('prints on every ticket, and one written later reaches the tickets not ready yet, a retry included', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till, undefined, { note: 'Serve together' });
    const { kots, order: sentOrder } = await send(till, order.id);
    expect(kots.map((kot) => kot.note)).toEqual(['Serve together', 'Serve together']);
    await move(kots[0].id, 'READY', till.session);

    const change = { order_id: order.id, client_op_id: op('note'), lines: [], note: 'Nut allergy' };
    const update = (input: object) => Mutation.updateVenuePosOrderLines({}, { input, deviceSession: till.session }, counter());
    expect(await update(change)).toMatchObject({ note: 'Nut allergy', total_paise: sentOrder.total_paise });
    const notes = async () => (await Query.venueOrdersBoard({}, { venue_id: venue.venueId, deviceSession: till.session }, counter())).cards.map((card) => [card.id, card.note]);
    const after = [[kots[0].id, 'Serve together'], [kots[1].id, 'Nut allergy']];
    expect(new Map((await notes()) as [string, string][])).toEqual(new Map(after as [string, string][]));

    // The answer was lost before the tickets were written: the retry writes them.
    await VenueKotModel.updateOne({ _id: new Types.ObjectId(kots[1].id) }, { $set: { note: 'Serve together' } });
    await update(change);
    expect(new Map((await notes()) as [string, string][]).get(kots[1].id)).toBe('Nut allergy');

    // A change of items alone leaves the note as it is; an empty note clears it.
    expect((await update({ order_id: order.id, client_op_id: op('lines'), lines: [] })).note).toBe('Nut allergy');
    await update({ order_id: order.id, client_op_id: op('clear'), lines: [], note: '' });
    expect(new Map((await notes()) as [string, string | null][]).get(kots[1].id)).toBeNull();
  });
});

describe('sending tickets to the kitchen', () => {
  it('prints one ticket per station for the unsent lines and stamps them sent', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const sent = await send(till, order.id);
    expect(sent.kots.map((kot) => [kot.kot_no, kot.station, kot.status, kot.order_no, kot.order_type])).toEqual([
      ['KOT 001', 'BAR', 'NEW', '#001', 'TAKEAWAY'],
      ['KOT 002', 'KITCHEN', 'NEW', '#001', 'TAKEAWAY'],
    ]);
    expect(sent.new_kot_ids).toEqual(sent.kots.map((kot) => kot.id));
    expect(sent.order.lines.every((line) => line.sent && line.kot_id)).toBe(true);
    expect(sent.kots[0].lines).toEqual([{ line_id: sent.order.lines[0].id, name: 'Cappuccino', size: null, modifiers: ['Oat'], note: null, qty: 2 }]);
    expect(sent.kots[0]).toMatchObject({ table_label: null, ready_at: null, served_at: null });
  });

  it('sends only what was added since, and a resend prints nothing new', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const first = await send(till, order.id);
    const again = await send(till, order.id);
    expect(again.new_kot_ids).toEqual([]);
    expect(again.kots.map((kot) => kot.id)).toEqual(first.kots.map((kot) => kot.id));
    await Mutation.updateVenuePosOrderLines(
      {},
      { input: { order_id: order.id, client_op_id: op(), lines: [{ dish_id: venue.dishes.croissant, qty: 2 }] }, deviceSession: till.session },
      counter()
    );
    const added = await send(till, order.id);
    expect(added.new_kot_ids).toHaveLength(1);
    expect(added.kots.map((kot) => kot.kot_no)).toEqual(['KOT 001', 'KOT 002', 'KOT 003']);
    expect(added.kots[2].lines).toEqual([expect.objectContaining({ name: 'Croissant', qty: 2 })]);
  });

  it('prints each station once when two sends of one bill land together', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await Promise.all([send(till, order.id), send(till, order.id)]);
    const kots = await VenueKotModel.find({ order_id: new Types.ObjectId(order.id) }).lean();
    expect(kots.map((kot) => kot.station).sort((a, b) => a.localeCompare(b))).toEqual(['BAR', 'KITCHEN']);
  });

  it('writes a ticket whose write was cut off on the next send of the bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    jest.spyOn(VenueKotModel, 'create').mockRejectedValueOnce(new Error('primary stepped down'));
    await expect(send(till, order.id)).rejects.toThrow('primary stepped down');
    expect(await VenueKotModel.countDocuments({ order_id: new Types.ObjectId(order.id) })).toBe(0);
    const retried = await send(till, order.id);
    expect(retried.new_kot_ids).toHaveLength(2);
    expect(retried.order.lines.every((line) => line.sent)).toBe(true);
  });

  it('prints a dine-in table, sizes and notes on the ticket, and refuses a void bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const table = await VenueTableModel.create({ venue_id: new Types.ObjectId(venue.venueId), label: 'T7', label_key: 't7', seats: 2, qr_token: new Types.ObjectId().toHexString() });
    const order = await ringUp(venue, till, [{ dish_id: venue.dishes.coldBrew, size: 'Large', qty: 1, note: 'no ice' }], { type: 'DINE_IN', table_id: table._id.toHexString() });
    const [kot] = (await send(till, order.id)).kots;
    expect(kot).toMatchObject({ table_label: 'T7', order_type: 'DINE_IN', station: 'BAR', lines: [{ name: 'Cold Brew', size: 'Large', note: 'no ice', qty: 1, modifiers: [] }] });
    const empty = await ringUp(venue, till, []);
    await Mutation.voidVenuePosOrder({}, { input: { order_id: empty.id, client_op_id: op(), reason: 'Mistake', approval: managerApproval(till) }, deviceSession: till.session }, counter());
    expect(await refusal(() => send(till, empty.id))).toMatchObject({ code: 'POS_ORDER_CLOSED', message: 'Bill #002 is void' });
  });

  it('reprints the same ticket for the counter, never for the kitchen screen', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const [kot] = (await send(till, (await ringUp(venue, till)).id)).kots;
    const again = await Mutation.reprintVenuePosKot({}, { kot_id: kot.id, deviceSession: till.session }, counter());
    expect(again).toEqual(kot);
    expect(await VenueKotModel.countDocuments({})).toBe(2);
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect((await refusal(() => Mutation.reprintVenuePosKot({}, { kot_id: kot.id, deviceSession: kitchen.session }, counter()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect(await refusal(() => Mutation.reprintVenuePosKot({}, { kot_id: new Types.ObjectId().toHexString() }, venue.owner))).toMatchObject({ code: 'NOT_FOUND', message: 'Ticket not found' });
  });
});

describe('moving a ticket', () => {
  it('moves forward only, stamping each step, and the same step again changes nothing', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const kitchen = await pairDevice(venue, 'KITCHEN');
    const [kot] = (await send(till, (await ringUp(venue, till)).id)).kots;
    const preparing = await move(kot.id, 'PREPARING', kitchen.session);
    expect(preparing.status).toBe('PREPARING');
    expect((await VenueKotModel.findById(kot.id).lean())?.preparing_at).toBeInstanceOf(Date);
    expect(await move(kot.id, 'PREPARING', kitchen.session)).toEqual(preparing);
    const ready = await move(kot.id, 'READY', till.session);
    expect(ready.ready_at).toEqual(expect.any(String));
    const manager = await pairDevice(venue, 'MANAGER');
    const served = await move(kot.id, 'SERVED', manager.session);
    expect(served).toMatchObject({ status: 'SERVED', served_at: expect.any(String) });
    for (const back of ['NEW', 'READY']) {
      expect(await refusal(() => move(kot.id, back, kitchen.session))).toMatchObject({ code: 'POS_CONFLICT', message: 'This ticket has already moved past that step' });
    }
  });

  it('lets the owner skip ahead, refuses a camera, and answers an unknown ticket as not found', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const [kot] = (await send(till, (await ringUp(venue, till)).id)).kots;
    const camera = await pairDevice(venue, 'CAMERA');
    expect((await refusal(() => move(kot.id, 'READY', camera.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect((await Mutation.setVenueKotStatus({}, { kot_id: kot.id, status: 'SERVED' }, venue.owner)).status).toBe('SERVED');
    expect((await refusal(() => move(new Types.ObjectId().toHexString(), 'READY', till.session))).code).toBe('NOT_FOUND');
    expect((await refusal(() => move(kot.id, 'COOKED', till.session))).code).toBe('BAD_USER_INPUT');
  });
});

describe('the Orders board', () => {
  async function qrOrder(venue: PosVenue, label: string, status: FoodOrderStatus, options: { payment?: FoodPaymentStatus; createdAt?: Date; paidAt?: Date | null } = {}) {
    const order = await seedFoodOrder(venue.venueId, label, { payment: options.payment, paidAt: options.paidAt, createdAt: options.createdAt });
    await VenueFoodOrderModel.updateOne({ _id: order._id }, { $set: { status } });
    return order._id.toHexString();
  }

  const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE);

  it('shows paid QR orders beside the counter’s tickets, oldest first, with the tab counts', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const placed = await qrOrder(venue, 'T1', 'PLACED', { createdAt: ago(30), paidAt: ago(30) });
    const accepted = await qrOrder(venue, 'T2', 'ACCEPTED', { createdAt: ago(25), paidAt: ago(25) });
    const preparing = await qrOrder(venue, '', 'PREPARING', { createdAt: ago(20), paidAt: null });
    const ready = await qrOrder(venue, 'T4', 'READY', { createdAt: ago(15), paidAt: ago(15) });
    const servedToday = await qrOrder(venue, 'T5', 'SERVED', { createdAt: ago(1), paidAt: ago(1) });
    await qrOrder(venue, 'T6', 'SERVED', { createdAt: ago(3 * 24 * 60), paidAt: ago(3 * 24 * 60) });
    await qrOrder(venue, 'T7', 'PLACED', { payment: 'PENDING', paidAt: null });
    await qrOrder(venue, 'T8', 'CANCELLED', { payment: 'REFUND_PENDING', createdAt: ago(5), paidAt: ago(5) });

    const [bar, kitchen] = (await send(till, (await ringUp(venue, till)).id)).kots;
    await VenueKotModel.updateOne({ _id: new Types.ObjectId(kitchen.id) }, { $set: { sent_at: ago(2 * 24 * 60) } });
    await move(bar.id, 'READY', till.session);
    const [oldServed] = (await send(till, (await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 1 }])).id)).kots;
    await move(oldServed.id, 'SERVED', till.session);
    await VenueKotModel.updateOne({ _id: new Types.ObjectId(oldServed.id) }, { $set: { sent_at: ago(2 * 24 * 60) } });

    const board = await Query.venueOrdersBoard({}, { venue_id: venue.venueId, deviceSession: till.session }, counter());
    expect(board.cards.map((card) => [card.source, card.id, card.status])).toEqual([
      ['POS', kitchen.id, 'NEW'],
      ['QR', placed, 'NEW'],
      ['QR', accepted, 'NEW'],
      ['QR', preparing, 'PREPARING'],
      ['QR', ready, 'READY'],
      ['QR', servedToday, 'SERVED'],
      ['POS', bar.id, 'READY'],
    ]);
    expect(board.counts).toEqual({ active: 4, ready: 2, served: 1 });
    expect(board.oldest_active_seconds).toBeGreaterThanOrEqual(2 * 24 * 3600 - 5);
    const qr = board.cards[1];
    expect(qr).toMatchObject({ title: qr.order_no, order_type: null, table_label: 'T1', station: null, movable: false, note: null, lines: [{ name: 'Cold coffee', qty: 1, size: null, modifiers: [], note: null }] });
    expect(board.cards[3]).toMatchObject({ table_label: null, placed_at: expect.any(String) });
    expect(Date.parse(board.cards[3].placed_at)).toBeLessThanOrEqual(Date.now() - 19 * MINUTE);
    expect(board.cards[0]).toMatchObject({ title: kitchen.kot_no, order_no: '#001', order_type: 'TAKEAWAY', station: 'KITCHEN', movable: true, table_label: null });
  });

  it('is read by the kitchen screen and the owner, never by a camera; an empty board has no oldest', async () => {
    const venue = await makePosVenue();
    const kitchen = await pairDevice(venue, 'KITCHEN');
    const empty = await Query.venueOrdersBoard({}, { venue_id: venue.venueId, deviceSession: kitchen.session }, counter());
    expect(empty).toEqual({ cards: [], counts: { active: 0, ready: 0, served: 0 }, oldest_active_seconds: null });
    await qrOrder(venue, 'T1', 'READY');
    expect((await Query.venueOrdersBoard({}, { venue_id: venue.venueId }, venue.owner)).oldest_active_seconds).toBeNull();
    const camera = await pairDevice(venue, 'CAMERA');
    expect((await refusal(() => Query.venueOrdersBoard({}, { venue_id: venue.venueId, deviceSession: camera.session }, counter()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  });
});
