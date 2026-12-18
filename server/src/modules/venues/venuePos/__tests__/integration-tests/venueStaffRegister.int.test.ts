/**
 * The counter's people and tills, against the in-memory database: staff are
 * listed, edited and switched off (never deleted), PINs are 4–6 digits, only
 * ever hashed, and locked after a run of wrong ones; registers merge their
 * settings and run on one paired REGISTER device each; and who must type a
 * manager's PIN to approve is decided on the server.
 */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { pairDevice, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { POS_PIN_LOCK_MINUTES } from '../../venuePos.constants';
import { PosMathError } from '../../venuePos.math';
import { isDuplicateKey, money, recordPosEvent } from '../../venuePos.shared';
import { VenuePosEventModel } from '../../venuePosEvent.model';
import { VenueRegisterModel } from '../../venueRegister.model';
import { VenueStaffModel } from '../../venueStaff.model';
import { verifyStaffPin } from '../../venueStaff.service';
import {
  CASHIER_PIN,
  MANAGER_PIN,
  Mutation,
  Query,
  addStaff,
  counter,
  initPosModels,
  makePosVenue,
  makeTill,
  managerApproval,
  op,
  ringUp,
  type PosVenue,
  type Till,
} from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

const saveStaff = (venue: PosVenue, input: Record<string, unknown>, session?: string) =>
  Mutation.saveVenueStaffMember({}, { venue_id: venue.venueId, input, deviceSession: session }, session ? counter() : venue.owner);

const setPin = (venue: PosVenue, staffId: string, pin: string) => Mutation.setVenueStaffPin({}, { venue_id: venue.venueId, input: { staff_id: staffId, pin } }, venue.owner);

const listStaff = (venue: PosVenue, session?: string) => Query.venueStaffMembers({}, { venue_id: venue.venueId, deviceSession: session }, session ? counter() : venue.owner);

const saveRegister = (venue: PosVenue, input: Record<string, unknown>) => Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input }, venue.owner);

/** Approve a void of an unpaid bill on the till: the one place a register asks for a manager's PIN with nothing else in the way. */
const voidWith = async (venue: PosVenue, till: Till, approval: unknown) => {
  const order = await ringUp(venue, till, []);
  return Mutation.voidVenuePosOrder({}, { input: { order_id: order.id, client_op_id: op('void'), reason: 'Test void', approval }, deviceSession: till.session }, counter());
};

describe('staff', () => {
  it('adds, edits and switches off a person; the list shows the active first, by name', async () => {
    const venue = await makePosVenue();
    const zara = await saveStaff(venue, { name: ' Zara ', role: 'CHEF' });
    expect(zara).toMatchObject({ venue_id: venue.venueId, name: 'Zara', role: 'CHEF', active: true, pin_set: false, pin_locked_until: null });
    const amit = await saveStaff(venue, { name: 'Amit', role: 'WAITER' });
    const edited = await saveStaff(venue, { staff_id: zara.id, name: 'Zara K', role: 'MANAGER' });
    expect(edited).toMatchObject({ id: zara.id, name: 'Zara K', role: 'MANAGER', active: true });
    expect((await saveStaff(venue, { staff_id: zara.id, name: 'Zara K', role: 'MANAGER', active: false })).active).toBe(false);
    const removed = await Mutation.removeVenueStaffMember({}, { venue_id: venue.venueId, staff_id: amit.id }, venue.owner);
    expect(removed.active).toBe(false);
    await saveStaff(venue, { name: 'Bela', role: 'CASHIER' });
    expect((await listStaff(venue)).map((each) => [each.name, each.active])).toEqual([
      ['Bela', true],
      ['Amit', false],
      ['Zara K', false],
    ]);
    expect(await VenueStaffModel.countDocuments({ venue_id: new Types.ObjectId(venue.venueId) })).toBe(3);
    expect(await VenuePosEventModel.countDocuments({ type: 'STAFF_SAVED' })).toBe(5);
    expect(await VenuePosEventModel.countDocuments({ type: 'STAFF_REMOVED' })).toBe(1);
  });

  it('refuses a missing or long name, an unknown role, someone of another venue, and a 201st person', async () => {
    const venue = await makePosVenue();
    expect(await refusal(() => saveStaff(venue, { name: ' ', role: 'CHEF' }))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { name: 'Enter a name' } });
    expect((await refusal(() => saveStaff(venue, { name: 'x'.repeat(61), role: 'CHEF' }))).message).toBe('Keep the name under 60 characters');
    expect((await refusal(() => saveStaff(venue, { name: 'Ravi', role: 'BOSS' }))).message).toBe('Choose a role: cashier, manager, chef or waiter');
    const other = await makePosVenue();
    const theirs = await saveStaff(other, { name: 'Theirs', role: 'CHEF' });
    expect(await refusal(() => saveStaff(venue, { staff_id: theirs.id, name: 'Mine now', role: 'CHEF' }))).toMatchObject({ code: 'NOT_FOUND', message: 'Staff member not found' });
    expect((await refusal(() => Mutation.removeVenueStaffMember({}, { venue_id: venue.venueId, staff_id: theirs.id }, venue.owner))).code).toBe('NOT_FOUND');
    const venueId = new Types.ObjectId(venue.venueId);
    await VenueStaffModel.insertMany(Array.from({ length: 200 }, (_unused, index) => ({ venue_id: venueId, name: `Staff ${index}`, role: 'WAITER' })));
    expect(await refusal(() => saveStaff(venue, { name: 'One more', role: 'WAITER' }))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'A venue can list at most 200 staff' });
  });

  it('lets only the owner or the manager’s phone change staff; a register may list them', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    expect((await refusal(() => saveStaff(venue, { name: 'Sneaky', role: 'MANAGER' }, till.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect((await refusal(() => Mutation.setVenueStaffPin({}, { venue_id: venue.venueId, input: { staff_id: till.cashierId, pin: '9999' }, deviceSession: till.session }, counter()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    const manager = await pairDevice(venue, 'MANAGER');
    expect((await saveStaff(venue, { name: 'Neha', role: 'WAITER' }, manager.session)).name).toBe('Neha');
    expect((await listStaff(venue, till.session)).map((each) => each.name)).toEqual(['Meera', 'Neha', 'Ravi']);
  });

  it('takes a PIN of 4 to 6 digits only, and never sends it or its hash back', async () => {
    const venue = await makePosVenue();
    const staff = await saveStaff(venue, { name: 'Ravi', role: 'CASHIER' });
    for (const pin of ['12', '1234567', '12ab']) {
      expect(await refusal(() => setPin(venue, staff.id, pin))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { pin: 'Enter a PIN of 4 to 6 digits' } });
    }
    const set = await setPin(venue, staff.id, '123456');
    expect(set).toMatchObject({ id: staff.id, pin_set: true, pin_locked_until: null });
    expect(JSON.stringify([set, await listStaff(venue)])).not.toMatch(/pin_hash|123456/);
    const stored = await VenueStaffModel.findById(staff.id).select('+pin_hash').lean();
    expect(stored?.pin_hash).toMatch(/^\$2[aby]\$10\$/);
    expect(await VenuePosEventModel.countDocuments({ type: 'STAFF_PIN_SET' })).toBe(1);
  });
});

describe('PIN checks', () => {
  it('locks a PIN after five wrong tries, even against the right one, and records the lock once', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await refusal(() => voidWith(venue, till, managerApproval(till, '0000')))).code).toBe('POS_PIN_INVALID');
    }
    expect(await refusal(() => voidWith(venue, till, managerApproval(till)))).toMatchObject({ code: 'POS_PIN_LOCKED', message: `Too many wrong PINs. Try again in ${POS_PIN_LOCK_MINUTES} minutes.` });
    expect(await VenuePosEventModel.countDocuments({ type: 'STAFF_PIN_LOCKED' })).toBe(1);
    const meera = (await listStaff(venue)).find((each) => each.id === till.managerId);
    expect(Date.parse(meera?.pin_locked_until ?? '')).toBeGreaterThan(Date.now());
    await setPin(venue, till.managerId, MANAGER_PIN);
    expect((await voidWith(venue, till, managerApproval(till))).status).toBe('VOID');
  });

  it('forgets earlier wrong tries once the right PIN is typed, and a lock that has run out', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    await refusal(() => voidWith(venue, till, managerApproval(till, '0000')));
    expect((await VenueStaffModel.findById(till.managerId).lean())?.failed_pin_attempts).toBe(1);
    await voidWith(venue, till, managerApproval(till));
    expect((await VenueStaffModel.findById(till.managerId).lean())?.failed_pin_attempts).toBe(0);
    await VenueStaffModel.updateOne({ _id: new Types.ObjectId(till.managerId) }, { $set: { pin_locked_until: new Date(Date.now() - 60_000) } });
    expect((await listStaff(venue)).find((each) => each.id === till.managerId)?.pin_locked_until).toBeNull();
    expect((await voidWith(venue, till, managerApproval(till))).status).toBe('VOID');
  });

  it('does not record a lock another check took a moment earlier', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    await VenueStaffModel.updateOne({ _id: new Types.ObjectId(till.managerId) }, { $set: { failed_pin_attempts: 4 } });
    jest.spyOn(VenueStaffModel, 'updateOne').mockResolvedValueOnce({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0, upsertedId: null });
    expect((await refusal(() => voidWith(venue, till, managerApproval(till, '0000')))).code).toBe('POS_PIN_INVALID');
    expect(await VenuePosEventModel.countDocuments({ type: 'STAFF_PIN_LOCKED' })).toBe(0);
  });

  it('refuses a person removed while their PIN was being checked', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    jest.spyOn(VenueStaffModel, 'findOneAndUpdate').mockResolvedValueOnce(null);
    expect((await refusal(() => voidWith(venue, till, managerApproval(till, '0000')))).code).toBe('POS_PIN_INVALID');
    expect(await VenuePosEventModel.countDocuments({ type: 'STAFF_PIN_LOCKED' })).toBe(0);
  });

  it('refuses a cashier, a chef, someone switched off, someone without a PIN and someone of another venue as approver', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const chef = await addStaff(venue, 'Kabir', 'CHEF', '5555');
    const noPin = await addStaff(venue, 'Tara', 'MANAGER');
    const other = await makePosVenue();
    const outsider = await addStaff(other, 'Outsider', 'MANAGER', '7777');
    const cases = [
      { staff_id: till.cashierId, pin: CASHIER_PIN },
      { staff_id: chef, pin: '5555' },
      { staff_id: noPin, pin: '1111' },
      { staff_id: outsider, pin: '7777' },
      { staff_id: new Types.ObjectId().toHexString(), pin: '1111' },
    ];
    for (const approval of cases) {
      expect(await refusal(() => voidWith(venue, till, approval))).toMatchObject({ code: 'POS_PIN_INVALID', message: 'That PIN is not right' });
    }
    await Mutation.removeVenueStaffMember({}, { venue_id: venue.venueId, staff_id: till.managerId }, venue.owner);
    expect((await refusal(() => voidWith(venue, till, managerApproval(till)))).code).toBe('POS_PIN_INVALID');
    expect((await VenueStaffModel.findById(chef).lean())?.failed_pin_attempts).toBe(0);
  });

  it('checks a PIN for the roles asked, and nothing else', async () => {
    const venue = await makePosVenue();
    const cashier = await addStaff(venue, 'Ravi', 'CASHIER', CASHIER_PIN);
    const venueId = new Types.ObjectId(venue.venueId);
    expect((await verifyStaffPin(venueId, { staff_id: cashier, pin: CASHIER_PIN }, ['CASHIER'], null)).name).toBe('Ravi');
    expect((await refusal(() => verifyStaffPin(venueId, { staff_id: cashier, pin: CASHIER_PIN }, ['MANAGER'], null))).code).toBe('POS_PIN_INVALID');
  });
});

describe('who approves', () => {
  it('needs no PIN from the owner or the manager’s phone, and none on a register with approval off', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till, []);
    const owned = await Mutation.voidVenuePosOrder({}, { input: { order_id: order.id, client_op_id: op(), reason: 'Owner said so' } }, venue.owner);
    expect(owned).toMatchObject({ status: 'VOID' });
    expect(await VenuePosEventModel.findOne({ type: 'ORDER_VOIDED' }).lean()).toMatchObject({ actor: { kind: 'OWNER', label: 'Owner', user_id: venue.ownerId, approved_by_staff_id: '' } });
    const manager = await pairDevice(venue, 'MANAGER');
    const second = await ringUp(venue, till, []);
    const byPhone = await Mutation.voidVenuePosOrder({}, { input: { order_id: second.id, client_op_id: op(), reason: 'Manager said so' }, deviceSession: manager.session }, counter());
    expect(byPhone.void_reason).toBe('Manager said so');
    await saveRegister(venue, { register_id: till.registerId, name: 'Counter 1', settings: { manager_approval: false } });
    expect((await voidWith(venue, till, null)).status).toBe('VOID');
  });

  it('asks a register for a PIN when its settings were never written, and refuses a malformed approval', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    await VenueRegisterModel.collection.updateOne({ _id: new Types.ObjectId(till.registerId) }, { $set: { settings: null } });
    expect((await refusal(() => voidWith(venue, till, undefined))).code).toBe('POS_APPROVAL_REQUIRED');
    expect(await refusal(() => voidWith(venue, till, { staff_id: 'nope', pin: MANAGER_PIN }))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { staff_id: 'Choose who is approving' } });
    expect((await voidWith(venue, till, managerApproval(till))).status).toBe('VOID');
  });
});

describe('registers', () => {
  it('adds a register with every default, and merges a later save into what it has', async () => {
    const venue = await makePosVenue();
    const added = await saveRegister(venue, { name: ' Register 01 ' });
    expect(added).toEqual({
      id: expect.any(String),
      venue_id: venue.venueId,
      name: 'Register 01',
      location: '',
      device_id: null,
      active: true,
      open_shift_id: null,
      settings: { manager_approval: true, barcode_scanner: false, receipt_printer: null, card_terminal: null, print_receipt_after_payment: false, kitchen_stations: ['BAR', 'KITCHEN'] },
    });
    const full = await saveRegister(venue, {
      register_id: added.id,
      name: 'Register 01',
      location: 'Front counter',
      settings: {
        manager_approval: false,
        barcode_scanner: true,
        print_receipt_after_payment: true,
        receipt_printer: { type: 'BLUETOOTH', width: 58 },
        card_terminal: { label: 'Pine Labs' },
        kitchen_stations: ['BAR', 'BAR'],
      },
    });
    expect(full).toMatchObject({
      location: 'Front counter',
      settings: { manager_approval: false, barcode_scanner: true, print_receipt_after_payment: true, receipt_printer: { type: 'BLUETOOTH', width: 58, name: '' }, card_terminal: { label: 'Pine Labs', paired: false }, kitchen_stations: ['BAR'] },
    });
    const kept = await saveRegister(venue, { register_id: added.id, name: 'Register 1', settings: { receipt_printer: { type: 'NETWORK', width: 80, name: 'Epson' }, card_terminal: { paired: true } } });
    expect(kept).toMatchObject({
      name: 'Register 1',
      location: 'Front counter',
      settings: { manager_approval: false, barcode_scanner: true, receipt_printer: { type: 'NETWORK', width: 80, name: 'Epson' }, card_terminal: { label: '', paired: true }, kitchen_stations: ['BAR'] },
    });
    const cleared = await saveRegister(venue, { register_id: added.id, name: 'Register 1', active: false, settings: { receipt_printer: null, card_terminal: null } });
    expect(cleared).toMatchObject({ active: false, settings: { receipt_printer: null, card_terminal: null, manager_approval: false } });
    expect(await VenuePosEventModel.findOne({ type: 'REGISTER_SAVED' }).sort({ _id: -1 }).lean()).toMatchObject({ data: { manager_approval: false } });
  });

  it('refuses a bad printer, a long name, and a 21st register', async () => {
    const venue = await makePosVenue();
    expect((await refusal(() => saveRegister(venue, { name: 'R1', settings: { receipt_printer: { type: 'BLUETOOTH', width: 72 } } }))).message).toBe('Choose a 58 mm or 80 mm printer');
    expect((await refusal(() => saveRegister(venue, { name: 'x'.repeat(41) }))).message).toBe('Keep the register name short');
    expect((await refusal(() => saveRegister(venue, { register_id: new Types.ObjectId().toHexString(), name: 'Ghost' }))).code).toBe('NOT_FOUND');
    const venueId = new Types.ObjectId(venue.venueId);
    await VenueRegisterModel.insertMany(Array.from({ length: 20 }, (_unused, index) => ({ venue_id: venueId, name: `R${index}` })));
    expect(await refusal(() => saveRegister(venue, { name: 'One more' }))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'A venue can have at most 20 registers' });
  });

  it('binds only a paired REGISTER device of this venue, one register per device, and unbinds it', async () => {
    const venue = await makePosVenue();
    const register = await pairDevice(venue, 'REGISTER');
    const kitchen = await pairDevice(venue, 'KITCHEN');
    const revoked = await pairDevice(venue, 'REGISTER');
    await VenueDeviceModel.updateOne({ _id: new Types.ObjectId(revoked.deviceId) }, { $set: { revoked_at: new Date() } });
    const other = await makePosVenue();
    const theirs = await pairDevice(other, 'REGISTER');
    for (const deviceId of [kitchen.deviceId, revoked.deviceId, theirs.deviceId]) {
      expect(await refusal(() => saveRegister(venue, { name: 'R1', device_id: deviceId }))).toMatchObject({ fields: { device_id: 'Choose a paired register device of this venue' } });
    }
    const first = await saveRegister(venue, { name: 'R1', device_id: register.deviceId });
    expect(first.device_id).toBe(register.deviceId);
    expect(await refusal(() => saveRegister(venue, { name: 'R2', device_id: register.deviceId }))).toMatchObject({ fields: { device_id: 'That device already runs another register' } });
    expect((await saveRegister(venue, { register_id: first.id, name: 'R1' })).device_id).toBe(register.deviceId);
    expect((await saveRegister(venue, { register_id: first.id, name: 'R1', device_id: null })).device_id).toBeNull();
    expect((await saveRegister(venue, { name: 'R2', device_id: register.deviceId })).device_id).toBe(register.deviceId);
  });

  it('passes on an unexpected write failure as it is', async () => {
    const venue = await makePosVenue();
    jest.spyOn(VenueRegisterModel.prototype, 'save').mockRejectedValueOnce(new Error('primary stepped down'));
    expect((await refusal(() => saveRegister(venue, { name: 'R1' }))).message).toBe('primary stepped down');
  });

  it('lists registers active first with their open shift, and reads a register saved before settings existed', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const legacyId = new Types.ObjectId();
    await VenueRegisterModel.collection.insertOne({ _id: legacyId, venue_id: new Types.ObjectId(venue.venueId), name: 'Old till', location: null, device_id: null, settings: null, active: false });
    const registers = await Query.venueRegisters({}, { venue_id: venue.venueId, deviceSession: till.session }, counter());
    expect(registers.map((each) => [each.name, each.open_shift_id])).toEqual([
      ['Counter 1', till.shiftId],
      ['Old till', null],
    ]);
    expect(registers[1]).toMatchObject({ location: '', device_id: null, settings: { manager_approval: true, kitchen_stations: ['BAR', 'KITCHEN'], receipt_printer: null } });
    expect(await saveRegister(venue, { register_id: legacyId.toHexString(), name: 'Old till' })).toMatchObject({ location: '', settings: { manager_approval: true } });
  });
});

describe('the shared POS helpers', () => {
  it('labels a row the system wrote, drops a duplicate quietly, and logs any other failure without failing the work', async () => {
    const venue = await makePosVenue();
    const venueId = new Types.ObjectId(venue.venueId);
    await recordPosEvent({ venueId, type: 'PAYMENT_CONFIRMED', actor: null, dedupeKey: 'pos-test:1' });
    await recordPosEvent({ venueId, type: 'PAYMENT_CONFIRMED', actor: null, dedupeKey: 'pos-test:1' });
    const rows = await VenuePosEventModel.find({ dedupe_key: 'pos-test:1' }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ order_id: null, shift_id: null, actor: { kind: 'SYSTEM', label: 'System', device_id: '', user_id: '' } });
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    jest.spyOn(VenuePosEventModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    expect((await saveStaff(venue, { name: 'Ravi', role: 'CASHIER' })).name).toBe('Ravi');
    expect(warn).toHaveBeenCalledWith('venue-pos', 'recordPosEvent', expect.objectContaining({ type: 'STAFF_SAVED', venueId: venue.venueId }));
  });

  it('turns only a money-math refusal into a field refusal', async () => {
    expect(await refusal(() => money(() => { throw new PosMathError('amount_paise', 'Too much'); }))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { amount_paise: 'Too much' } });
    expect(() => money(() => { throw new Error('boom'); })).toThrow('boom');
    expect(money(() => 42)).toBe(42);
    expect(isDuplicateKey(null)).toBe(false);
    expect(isDuplicateKey({ code: 11000 })).toBe(true);
  });
});
