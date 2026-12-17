/**
 * Sales a register rang up offline, sent once it is back: cash only, each
 * applied once however often the batch is resent, priced from the menu by
 * the server, and one bad sale never stopping the rest.
 */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { pairDevice, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenuePosEventModel } from '../../venuePosEvent.model';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import { VenueShiftModel } from '../../venueShift.model';
import { Mutation, Query, counter, exampleLines, initPosModels, makePosVenue, makeTill, op, type PosVenue, type Till } from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

const MADE_AT = '2026-12-17T08:30:00.000Z';

const sale = (venue: PosVenue, overrides: Record<string, unknown> = {}) => ({
  client_op_id: op('offline'),
  local_no: 'L01',
  type: 'TAKEAWAY',
  lines: exampleLines(venue),
  payment_method: 'CASH',
  amount_paise: 56000,
  tendered_paise: 60000,
  created_at: MADE_AT,
  ...overrides,
});

const sync = (till: Till, sales: unknown[], session: string | undefined = till.session, registerId = till.registerId) =>
  Mutation.syncVenuePosOfflineSales({}, { input: { register_id: registerId, sales }, deviceSession: session }, counter());

describe('syncing offline sales', () => {
  it('records a cash sale as a paid offline bill in the open shift, with its change', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const [result] = await sync(till, [sale(venue, { note: ' Paid in coins ' })]);
    expect(result).toMatchObject({ local_no: 'L01', status: 'CREATED', warnings: [], message: '' });
    expect(result.order).toMatchObject({
      order_no: '#001',
      source: 'OFFLINE',
      local_no: 'L01',
      type: 'TAKEAWAY',
      register_id: till.registerId,
      shift_id: till.shiftId,
      total_paise: 56000,
      paid_paise: 56000,
      due_paise: 0,
      status: 'PAID',
      note: 'Paid in coins',
      payments: [{ method: 'CASH', amount_paise: 56000, status: 'CONFIRMED', tendered_paise: 60000, change_paise: 4000, recorded_by: 'Counter phone', created_at: MADE_AT }],
    });
    const stored = await VenuePosOrderModel.findOne({ local_no: 'L01' }).lean();
    expect(stored?.offline_created_at?.toISOString()).toBe(MADE_AT);
    expect(stored?.paid_shift_id?.toHexString()).toBe(till.shiftId);
    expect(await VenuePosEventModel.findOne({ type: 'OFFLINE_SYNCED' }).lean()).toMatchObject({
      data: { order_no: '#001', local_no: 'L01', total_paise: 56000, cash_paise: 56000, register_amount_paise: 56000 },
    });
    // The drawer now expects the offline cash too.
    expect(await Query.venueShift({}, { id: till.shiftId, deviceSession: till.session }, counter())).toMatchObject({ order_count: 1, expected_cash_paise: 256000 });
  });

  it('applies a resent batch once, and refuses card and UPI sales', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const first = sale(venue);
    const [created] = await sync(till, [first]);
    const results = await sync(till, [
      first,
      sale(venue, { local_no: 'L02', payment_method: 'UPI' }),
      sale(venue, { local_no: 'L03', payment_method: 'CARD' }),
    ]);
    expect(results.map((each) => [each.local_no, each.status, each.message])).toEqual([
      ['L01', 'DUPLICATE', ''],
      ['L02', 'REFUSED', 'Only cash sales are taken offline'],
      ['L03', 'REFUSED', 'Only cash sales are taken offline'],
    ]);
    expect(results[0].order?.id).toBe(created.order?.id);
    expect(results[1].order).toBeNull();
    expect(await VenuePosOrderModel.countDocuments({ venue_id: new Types.ObjectId(venue.venueId) })).toBe(1);
    expect(await VenuePosEventModel.countDocuments({ type: 'OFFLINE_SYNCED' })).toBe(1);
  });

  it('prices a dish sold out since the sale, and refuses one no longer on the menu', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const results = await sync(till, [
      sale(venue, { lines: [{ dish_id: venue.dishes.brownie, qty: 2 }], amount_paise: 24000, tendered_paise: 24000 }),
      sale(venue, { local_no: 'L02', lines: [{ dish_id: new Types.ObjectId().toHexString(), qty: 1 }] }),
    ]);
    expect(results[0]).toMatchObject({ status: 'CREATED', order: { status: 'PAID', total_paise: 24000, lines: [{ name: 'Brownie', qty: 2, line_paise: 24000 }] } });
    expect(results[1]).toMatchObject({ local_no: 'L02', status: 'REFUSED', order: null, message: 'That dish is no longer on the menu' });
  });

  it('records a sale charged at another price with a warning: never more cash than the bill, any shortfall left due', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const results = await sync(till, [
      sale(venue, { local_no: 'L01', amount_paise: 60000, tendered_paise: 60000 }),
      sale(venue, { local_no: 'L02', amount_paise: 50000, tendered_paise: 50000 }),
      sale(venue, { local_no: 'L03', amount_paise: 0, tendered_paise: 0 }),
    ]);
    expect(results.map((each) => each.warnings)).toEqual([['PRICE_CHANGED'], ['PRICE_CHANGED'], ['PRICE_CHANGED']]);
    expect(results[0].order).toMatchObject({ status: 'PAID', paid_paise: 56000, due_paise: 0, payments: [{ amount_paise: 56000, tendered_paise: 60000, change_paise: 4000 }] });
    expect(results[1].order).toMatchObject({ status: 'OPEN', paid_paise: 50000, due_paise: 6000, paid_at: null, payments: [{ amount_paise: 50000, change_paise: 0 }] });
    expect(results[2].order).toMatchObject({ status: 'OPEN', paid_paise: 0, due_paise: 56000, payments: [] });
    expect(await VenuePosOrderModel.findOne({ local_no: 'L02' }).select('paid_shift_id').lean()).toMatchObject({ paid_shift_id: null });
    expect(warn).toHaveBeenCalledWith('venue-pos', 'offlinePriceChanged', { orderNo: '#002', localNo: 'L02', venueId: venue.venueId });
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('refuses a malformed sale with the first problem and keeps going', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const results = await sync(till, [
      sale(venue, { local_no: 'L01', lines: [] }),
      sale(venue, { local_no: 'L02', created_at: 'yesterday' }),
      'not a sale',
      { client_op_id: 42, local_no: null },
      sale(venue, { local_no: 'L05' }),
    ]);
    expect(results.map((each) => [each.client_op_id === '' ? '' : 'echoed', each.local_no, each.status, each.message])).toEqual([
      ['echoed', 'L01', 'REFUSED', 'A sale has at least one item'],
      ['echoed', 'L02', 'REFUSED', 'Send when the sale was made'],
      ['', '', 'REFUSED', expect.any(String)],
      ['', '', 'REFUSED', expect.any(String)],
      ['echoed', 'L05', 'CREATED', ''],
    ]);
    expect(results[2].message.length).toBeGreaterThan(0);
  });

  it('logs a sale that failed for an unexpected reason, tells the register to resend it, and records the rest', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const failure = new Error('primary stepped down');
    jest.spyOn(VenuePosOrderModel, 'create').mockRejectedValueOnce(failure);
    const results = await sync(till, [sale(venue, { local_no: 'L01' }), sale(venue, { local_no: 'L02' })]);
    expect(results.map((each) => [each.local_no, each.status, each.message])).toEqual([
      ['L01', 'REFUSED', 'This sale could not be recorded. Send it again.'],
      ['L02', 'CREATED', ''],
    ]);
    expect(error).toHaveBeenCalledWith('venue-pos', 'offlineSaleFailed', { error: failure });
    expect(results[0].message).not.toContain('primary');
  });

  it('answers a sale that another send recorded at the same moment as a duplicate', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const same = sale(venue);
    // The other send wrote this sale between our check and our write.
    jest.spyOn(VenuePosOrderModel, 'create').mockImplementationOnce((async () => {
      await sync(till, [same]);
      throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    }) as unknown as typeof VenuePosOrderModel.create);
    const [result] = await sync(till, [same]);
    expect(result).toMatchObject({ status: 'DUPLICATE', local_no: 'L01', order: { source: 'OFFLINE', status: 'PAID' } });
    expect(await VenuePosOrderModel.countDocuments({ client_op_id: same.client_op_id })).toBe(1);
  });

  it('needs an open shift, a batch of 1 to 50 sales, and a till allowed to take payments on its own register', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    expect(await refusal(() => sync(till, []))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { sales: 'Send at least one sale' } });
    const tooMany = Array.from({ length: 51 }, () => sale(venue));
    expect(await refusal(() => sync(till, tooMany))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { sales: 'Send at most 50 sales at a time' } });
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect((await refusal(() => sync(till, [sale(venue)], kitchen.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect((await refusal(() => sync(till, [sale(venue)], undefined, new Types.ObjectId().toHexString()))).code).toBe('NOT_FOUND');
    await VenueShiftModel.updateOne({ _id: new Types.ObjectId(till.shiftId) }, { $set: { status: 'CLOSED' } });
    expect(await refusal(() => sync(till, [sale(venue)]))).toMatchObject({ code: 'POS_SHIFT_REQUIRED', message: 'Open a shift on this register first' });
    expect(await VenuePosOrderModel.countDocuments({})).toBe(0);
  });
});
