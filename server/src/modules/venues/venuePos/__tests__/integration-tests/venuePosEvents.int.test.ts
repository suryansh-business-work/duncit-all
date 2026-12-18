/**
 * The counter's activity log and the barcode a register scans, against the
 * in-memory database: the log lists what the POS recorded, newest first, with
 * the bill and the approving manager named and nothing raw; only the owner and
 * the manager's phone read it; and the POS menu carries each dish's barcode.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { pairDevice, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { POS_EVENT_TYPES, VenuePosEventModel } from '../../venuePosEvent.model';
import { venuePosTypeDefs } from '../../venuePos.schema';
import { Mutation, Query, counter, initPosModels, makePosVenue, makeTill, managerApproval, op, ringUp, type PosVenue } from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));

const events = (venue: PosVenue, args: { limit?: number; deviceSession?: string } = {}) =>
  Query.venuePosEvents({}, { venue_id: venue.venueId, ...args }, args.deviceSession ? counter() : venue.owner);

describe('venuePosEvents', () => {
  it('lists the trail newest first, with the bill, the money and who approved it', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await Mutation.voidVenuePosOrder(
      {},
      { input: { order_id: order.id, client_op_id: op('void'), reason: 'Guest left', approval: managerApproval(till) }, deviceSession: till.session },
      counter()
    );
    const rows = await events(venue);
    expect(rows[0]).toEqual({
      id: expect.any(String),
      type: 'ORDER_VOIDED',
      actor: 'Counter phone',
      approved_by: 'Meera',
      order_no: order.order_no,
      amount_paise: 56000,
      created_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(rows[1]).toMatchObject({ type: 'ORDER_CREATED', approved_by: null, order_no: order.order_no, amount_paise: 56000 });
    // A shift's row reads its opening cash; a staff row is about no bill and no money.
    expect(rows.find((row) => row.type === 'SHIFT_OPENED')).toMatchObject({ order_no: null, amount_paise: 200000 });
    expect(rows.find((row) => row.type === 'STAFF_SAVED')).toMatchObject({ actor: 'Owner', order_no: null, amount_paise: null });
    const times = rows.map((row) => Date.parse(row.created_at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it('keeps to one venue, to the limit asked for, and to 50 rows by default', async () => {
    const venue = await makePosVenue();
    const other = await makePosVenue();
    const row = (venueId: string, index: number) => ({
      venue_id: new Types.ObjectId(venueId),
      type: 'REGISTER_SAVED',
      actor: { kind: 'OWNER', label: `Row ${index}` },
      created_at: new Date(Date.UTC(2026, 0, 1, 0, index)),
    });
    await VenuePosEventModel.insertMany([...Array.from({ length: 55 }, (_unused, index) => row(venue.venueId, index)), row(other.venueId, 99)]);
    const all = await events(venue);
    expect(all).toHaveLength(50);
    expect(all[0].actor).toBe('Row 54');
    expect((await events(venue, { limit: 2 })).map((each) => each.actor)).toEqual(['Row 54', 'Row 53']);
    expect((await refusal(() => events(venue, { limit: 101 }))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(() => events(venue, { limit: 0 }))).code).toBe('BAD_USER_INPUT');
  });

  it('leaves the bill and the approver blank when they are no longer there', async () => {
    const venue = await makePosVenue();
    await VenuePosEventModel.create({
      venue_id: new Types.ObjectId(venue.venueId),
      order_id: new Types.ObjectId(),
      type: 'REFUND_APPROVED',
      actor: { kind: 'DEVICE', label: 'Till', approved_by_staff_id: new Types.ObjectId().toHexString() },
      data: { amount_paise: 1500 },
    });
    expect(await events(venue)).toEqual([expect.objectContaining({ type: 'REFUND_APPROVED', order_no: null, approved_by: null, amount_paise: 1500 })]);
  });

  it('is the owner’s and the manager’s phone’s to read, never a register’s, a stranger’s or anyone signed out', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const manager = await pairDevice(venue, 'MANAGER');
    expect((await events(venue, { deviceSession: manager.session })).length).toBeGreaterThan(0);
    expect((await refusal(() => events(venue, { deviceSession: till.session }))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    const stranger = makeContext({ id: new Types.ObjectId().toHexString(), roles: ['USER'] });
    expect((await refusal(() => Query.venuePosEvents({}, { venue_id: venue.venueId }, stranger))).code).toBe('FORBIDDEN');
    expect((await refusal(() => Query.venuePosEvents({}, { venue_id: venue.venueId }, counter()))).code).toBe('UNAUTHENTICATED');
    await setVenueSmartFlags(false);
    expect((await refusal(() => events(venue))).code).toBe('FEATURE_DISABLED');
  });

  it('names every type the trail can record in the GraphQL enum', () => {
    const body = /enum VenuePosEventType \{([^}]*)\}/.exec(venuePosTypeDefs)?.[1] ?? '';
    expect(body.split('\n').map((line) => line.trim()).filter(Boolean)).toEqual([...POS_EVENT_TYPES]);
  });
});

describe('the barcode on the POS menu', () => {
  it('is the dish’s own, or null', async () => {
    const venue = await makePosVenue();
    await VenueModel.updateOne({ _id: venue.venueId, 'food_menu.name': 'Croissant' }, { $set: { 'food_menu.$.barcode': '8901234567890' } });
    const menu = await Query.venuePosMenu({}, { venue_id: venue.venueId }, venue.owner);
    expect(menu.dishes.find((dish) => dish.name === 'Croissant')?.barcode).toBe('8901234567890');
    expect(menu.dishes.find((dish) => dish.name === 'Cappuccino')?.barcode).toBeNull();
  });
});
