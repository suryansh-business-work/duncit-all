/**
 * The venue's plan in front of the Venue Smart calls, against the in-memory
 * database: what a venue may start only on a plan that has it, what it can
 * still finish once its plan has ended, and what the guest at a table sees.
 */
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VENUE_CAMERA_FLAG_FIELDS, VENUE_CAMERA_PLAN_FIELDS, venueCameraResolvers } from '@modules/venues/venueCamera/venueCamera.resolver';
import { guest, makeVenue, pairDevice, putOnPlan, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VENUE_DEVICE_PLAN_FIELDS, venueDeviceResolvers } from '@modules/venues/venueDevice/venueDevice.resolver';
import { counter, initPosModels, makePosVenue, makeTill, managerApproval, op, payCash, ringUp } from '@modules/venues/venuePos/__tests__/posTestKit';
import { VENUE_POS_FLAG_FIELDS, VENUE_POS_PLAN_FIELDS, venuePosResolvers } from '@modules/venues/venuePos/venuePos.resolver';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { VENUE_TABLE_FLAG_FIELDS, VENUE_TABLE_PLAN_FIELDS, venueTableResolvers } from '@modules/venues/venueTable/venueTable.resolver';
import { planForFeature } from '../../venuePlan.constants';
import { anyVenuePlanIncludes } from '../../venuePlan.gate';

type Call = (parent: unknown, args: Record<string, unknown>, ctx: unknown) => Promise<unknown>;

/** Every Venue Smart root field by name, as the schema calls it. */
const FIELDS = Object.fromEntries(
  [venuePosResolvers, venueTableResolvers, venueCameraResolvers, venueDeviceResolvers].flatMap((map) => [
    ...Object.entries(map.Query),
    ...Object.entries(map.Mutation),
  ])
) as unknown as Record<string, Call>;

const PLAN_FIELDS = [VENUE_POS_PLAN_FIELDS, VENUE_TABLE_PLAN_FIELDS, VENUE_CAMERA_PLAN_FIELDS, VENUE_DEVICE_PLAN_FIELDS].flatMap((map) =>
  Object.entries(map).flatMap(([flag, fields]) => fields.map((field) => ({ field, flag })))
);

const DAY = { from: '2026-12-01T00:00:00.000Z', to: '2026-12-02T00:00:00.000Z' };
const TRIANGLE = [
  { x: 0.1, y: 0.1 },
  { x: 0.4, y: 0.1 },
  { x: 0.1, y: 0.4 },
];

/** A working café: a till with an open bill, a table, and a camera phone on the door. */
async function workingVenue() {
  const venue = await makePosVenue();
  const till = await makeTill(venue);
  const bill = await ringUp(venue, till);
  const table = await venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'T1', seats: 4 } }, venue.owner);
  const phone = await pairDevice(venue, 'CAMERA', 'Door phone');
  const camera = await venueCameraResolvers.Mutation.saveVenueCameraSource(
    {},
    { input: { venue_id: venue.venueId, name: 'Door', kind: 'PHONE', purpose: 'ENTRY', capture_device_id: phone.deviceId } as never },
    venue.owner
  );
  return { venue, till, bill, table, phone, camera };
}

type Working = Awaited<ReturnType<typeof workingVenue>>;

/** Good arguments for each field that needs a plan: without the lock every one of these calls would be taken. */
const argsFor = ({ venue, till, bill, table, phone, camera }: Working): Record<string, Record<string, unknown>> => {
  const venue_id = venue.venueId;
  return {
    saveVenueStaffMember: { venue_id, input: { name: 'Asha', role: 'WAITER' } },
    setVenueStaffPin: { venue_id, input: { staff_id: till.cashierId, pin: '9876' } },
    saveVenueRegister: { venue_id, input: { name: 'Counter 2' } },
    openVenueShift: { input: { register_id: till.registerId, client_op_id: op('open'), opening_cash_paise: 0 } },
    createVenuePosOrder: { input: { venue_id, register_id: till.registerId, client_op_id: op('create'), type: 'TAKEAWAY', lines: [] } },
    updateVenuePosOrderLines: { input: { order_id: bill.id, version: bill.version, client_op_id: op('lines'), lines: [{ dish_id: venue.dishes.croissant, qty: 1 }] } },
    venueOrdersBoard: { venue_id },
    venueSalesReport: { venue_id, from: '2026-12-01', to: '2026-12-02' },
    venueTodaySummary: { venue_id },
    saveVenueTable: { input: { venue_id, label: 'T2', seats: 2 } },
    setVenueTableStatus: { id: table.id, status: 'RESERVED' },
    venueTableQrCode: { id: table.id },
    rotateVenueTableQr: { id: table.id },
    saveVenueCameraSource: { input: { venue_id, name: 'Back door', kind: 'IP', purpose: 'ENTRY', network: { host: '192.168.1.20' } } },
    setVenueCameraLine: { id: camera.id, line: null },
    setVenueTableZones: { id: camera.id, zones: [{ table_id: table.id, polygon: TRIANGLE }] },
    setVenueCameraSettings: { id: camera.id, settings: { fps: 5 } },
    claimVenueCameraCounter: { id: camera.id, deviceSession: phone.session },
    venueFloorStats: { venue_id, ...DAY },
    createVenuePairingCode: { input: { venue_id, role: 'CAMERA', device_name: 'Patio phone' } },
    setVenueDeviceRole: { device_id: phone.deviceId, role: 'PROCESSOR' },
  };
};

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));

describe('what a venue may start', () => {
  it('needs the plan that has the feature, and names it, for every call that starts something', async () => {
    const working = await workingVenue();
    const args = argsFor(working);
    expect(Object.keys(args).sort()).toEqual(PLAN_FIELDS.map(({ field }) => field).sort());
    await putOnPlan(working.venue.venueId, 'AI_SMART_PLUS', -1);
    for (const { field, flag } of PLAN_FIELDS) {
      const refused = await refusal(() => FIELDS[field]({}, args[field], working.venue.owner));
      const plan = planForFeature(flag);
      const name = { BASIC: 'Basic', SMART: 'Smart', AI_SMART_PLUS: 'AI Smart Plus', FREE: '' }[plan ?? 'FREE'];
      expect({ field, code: refused.code, message: refused.message }).toEqual({ field, code: 'VENUE_PLAN_REQUIRED', message: `This is part of the ${name} plan` });
    }
  });

  it('opens with the plan: a Basic venue has its tables and no counter', async () => {
    const venue = await makePosVenue();
    await putOnPlan(venue.venueId, 'BASIC');
    await expect(venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'T1', seats: 4 } }, venue.owner)).resolves.toMatchObject({ label: 'T1' });
    const register = () => venuePosResolvers.Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input: { name: 'Counter 1' } }, venue.owner);
    expect(await refusal(register)).toMatchObject({ code: 'VENUE_PLAN_REQUIRED' });
    await putOnPlan(venue.venueId, 'SMART');
    await expect(register()).resolves.toMatchObject({ name: 'Counter 1' });
  });

  it('holds a paired device to the plan of its venue', async () => {
    const { venue, till, phone, camera } = await workingVenue();
    await putOnPlan(venue.venueId, 'SMART');
    expect(await refusal(() => venueCameraResolvers.Mutation.claimVenueCameraCounter({}, { id: camera.id, deviceSession: phone.session }, guest()))).toMatchObject({
      code: 'VENUE_PLAN_REQUIRED',
    });
    await expect(ringUp(venue, till)).resolves.toMatchObject({ status: 'OPEN' });
    await putOnPlan(venue.venueId, 'SMART', -1);
    expect(await refusal(() => ringUp(venue, till))).toMatchObject({ code: 'VENUE_PLAN_REQUIRED' });
  });

  it('tells nobody else about a venue’s plan: a stranger is refused as a stranger', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const stranger = await makeVenue('Other Café');
    const save = (ctx: typeof stranger.owner) =>
      refusal(() => venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'T1', seats: 4 } }, ctx));
    const refused = await save(stranger.owner);
    expect(refused.code).not.toBe('VENUE_PLAN_REQUIRED');
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(refused.code);
    expect(await save(venue.owner)).toMatchObject({ code: 'VENUE_PLAN_REQUIRED' });
  });

  it('marks only fields that exist, under a switch their plan also sells', () => {
    const gated = [VENUE_POS_FLAG_FIELDS, VENUE_TABLE_FLAG_FIELDS, VENUE_CAMERA_FLAG_FIELDS].flatMap((map) => Object.values(map).flat()) as string[];
    for (const { field, flag } of PLAN_FIELDS) {
      expect(FIELDS[field]).toBeInstanceOf(Function);
      expect(planForFeature(flag)).not.toBeNull();
    }
    expect(gated).toContain('createVenuePosOrder');
    // One flag stands for every camera feature: true only while one plan sells them all.
    const { PHONE_CAMERAS, NETWORK_CAMERAS, FOOTFALL, TABLE_MONITORING } = VENUE_SMART_FLAG;
    expect(new Set([PHONE_CAMERAS, NETWORK_CAMERAS, FOOTFALL, TABLE_MONITORING].map(planForFeature))).toEqual(new Set(['AI_SMART_PLUS']));
  });
});

describe('a plan that ends in the middle of a service', () => {
  it('lets the venue take the money on an open bill, refund it and close the drawer', async () => {
    const { venue, till, bill } = await workingVenue();
    await putOnPlan(venue.venueId, 'SMART', -1);
    const paid = await payCash(till, bill.id, bill.total_paise);
    expect(paid.order.status).toBe('PAID');
    const refunded = await venuePosResolvers.Mutation.requestVenuePosRefund(
      {},
      {
        input: { order_id: bill.id, client_op_id: op('refund'), amount_paise: 1000, reason: 'Cold coffee', method: 'CASH_DRAWER' },
        deviceSession: till.session,
      },
      counter()
    );
    const approved = await venuePosResolvers.Mutation.approveVenuePosRefund(
      {},
      { input: { order_id: bill.id, refund_id: refunded.refunds[0].id, approval: managerApproval(till) }, deviceSession: till.session },
      counter()
    );
    expect(approved.refunds).toMatchObject([{ status: 'PROCESSED', amount_paise: 1000 }]);
    const closed = await venuePosResolvers.Mutation.closeVenueShift({}, { input: { shift_id: till.shiftId, counted_cash_paise: 200000 } }, venue.owner);
    expect(closed).toMatchObject({ status: 'CLOSED' });
  });

  it('keeps its records readable and what it added removable', async () => {
    const { venue, bill, table, phone, camera } = await workingVenue();
    await putOnPlan(venue.venueId, 'AI_SMART_PLUS', -1);
    const { owner, venueId } = venue;
    await expect(venuePosResolvers.Query.venuePosOrder({}, { id: bill.id }, owner)).resolves.toMatchObject({ id: bill.id });
    await expect(venueTableResolvers.Query.venueTables({}, { venue_id: venueId }, owner)).resolves.toBeTruthy();
    await expect(venueTableResolvers.Mutation.deleteVenueTable({}, { id: table.id }, owner)).resolves.toBe(true);
    await expect(venueCameraResolvers.Mutation.deleteVenueCameraSource({}, { id: camera.id }, owner)).resolves.toBe(true);
    await expect(venueDeviceResolvers.Mutation.revokeVenueDevice({}, { device_id: phone.deviceId }, owner)).resolves.toBeTruthy();
  });
});

describe('any of an owner’s venues (anyVenuePlanIncludes)', () => {
  it('holds a feature when one of the venues runs a plan that has it', async () => {
    const basic = await makeVenue('Corner Café', 'BASIC');
    const plus = await makeVenue('Brew Lab', 'AI_SMART_PLUS');
    expect(await anyVenuePlanIncludes([basic.venueId, plus.venueId], VENUE_SMART_FLAG.MCP)).toBe(true);
    expect(await anyVenuePlanIncludes([basic.venueId], VENUE_SMART_FLAG.MCP)).toBe(false);
    expect(await anyVenuePlanIncludes([basic.venueId], VENUE_SMART_FLAG.TABLES)).toBe(true);
  });

  it('counts neither a plan that has ended nor a venue on Free', async () => {
    const ended = await makeVenue('Old Café', 'AI_SMART_PLUS');
    await putOnPlan(ended.venueId, 'AI_SMART_PLUS', -1);
    const free = await makeVenue('Free Café', 'FREE');
    expect(await anyVenuePlanIncludes([ended.venueId, free.venueId], VENUE_SMART_FLAG.MCP)).toBe(false);
  });

  it('is nothing without a venue, and never locks a feature no plan sells', async () => {
    const free = await makeVenue('Free Café', 'FREE');
    expect(await anyVenuePlanIncludes([], VENUE_SMART_FLAG.MCP)).toBe(false);
    expect(await anyVenuePlanIncludes([], 'studio_venue_pods')).toBe(false);
    expect(await anyVenuePlanIncludes([free.venueId], 'studio_venue_pods')).toBe(true);
  });
});

describe('the guest at a table', () => {
  it('still opens the menu from the sticker once the plan has ended, and is offered no staff call', async () => {
    const venue = await makeVenue();
    const { id } = await venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'T1', seats: 4 } }, venue.owner);
    const qr_token = String((await VenueTableModel.findById(id).select('qr_token').lean())?.qr_token);
    const scan = () => venueTableResolvers.Query.venueTableByQr({}, { qr_token });
    expect(await scan()).toMatchObject({ table_label: 'T1', can_call_staff: true });
    await putOnPlan(venue.venueId, 'BASIC', -1);
    expect(await scan()).toMatchObject({ table_label: 'T1', can_call_staff: false });
    expect(await refusal(() => venueTableResolvers.Mutation.callVenueStaff({}, { qr_token }))).toMatchObject({ message: 'This venue does not take staff calls from the table' });
  });
});
