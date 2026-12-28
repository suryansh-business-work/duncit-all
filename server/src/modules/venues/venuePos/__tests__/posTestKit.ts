import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { PartnerIntegrationModel } from '@modules/venues/ecommBrand/partnerIntegration.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { pairDevice, putOnPlan } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { venuePosResolvers } from '../venuePos.resolver';
import { VenueKotModel } from '../venueKot.model';
import { VenuePosEventModel } from '../venuePosEvent.model';
import { VenuePosOrderModel } from '../venuePosOrder.model';
import { VenueRegisterModel } from '../venueRegister.model';
import { VenueShiftModel } from '../venueShift.model';
import { VenueStaffModel } from '../venueStaff.model';

/**
 * What the POS suites share: a café with a real menu (a BAR coffee with a milk
 * choice, a KITCHEN croissant, a cold brew in two sizes, a sold-out brownie),
 * its own Razorpay account, and a till: a REGISTER device bound to a register,
 * a manager and a cashier with PINs, and a shift opened with ₹2,000.
 *
 * The worked example every suite can lean on: 2 × (₹180 cappuccino + ₹30 oat)
 * + ₹140 croissant = ₹560 (56000 paise), no GST.
 */

export const { Query, Mutation } = venuePosResolvers;

export const MANAGER_PIN = '4321';
export const CASHIER_PIN = '1234';

let opSeq = 0;
/** A fresh client operation id, the way a register mints one per tap. */
export const op = (prefix = 'op') => {
  opSeq += 1;
  return `${prefix}-${opSeq}-${new Types.ObjectId().toHexString().slice(-8)}`;
};

export interface PosVenueOptions {
  taxMode?: 'INCLUSIVE' | 'EXCLUSIVE';
  gstPct?: number;
  /** Blank for a venue that is not GST registered. */
  gstin?: string;
  razorpay?: boolean;
}

export async function makePosVenue(options: PosVenueOptions = {}) {
  const ownerId = new Types.ObjectId();
  const account = options.razorpay === false
    ? null
    : await PartnerIntegrationModel.create({
        owner_user_id: ownerId,
        provider: 'RAZORPAY',
        integrations: { razorpay: { key_id: 'rzp_test_venue', key_secret: 'venue-secret', connected: true } },
      });
  const venue = await VenueModel.create({
    owner_user_id: ownerId,
    venue_name: 'Brew Lab',
    status: 'APPROVED',
    is_active: true,
    locality: 'Hazratganj',
    city: 'Lucknow',
    gstin: options.gstin ?? '09ABCDE1234F1Z5',
    offers_food: true,
    food_menu: [
      {
        name: 'Cappuccino',
        price: 180,
        diet: 'VEG',
        category: 'Coffee',
        station: 'BAR',
        modifier_groups: [{ name: 'Milk', required: false, choose: 'ONE', options: [{ name: 'Oat', price: 30 }, { name: 'Almond', price: 40 }] }],
      },
      { name: 'Croissant', price: 140, diet: 'VEG', category: 'Bakery', station: 'KITCHEN' },
      { name: 'Cold Brew', price: 160, diet: 'VEG', station: 'BAR', sizes: [{ name: 'Regular', ml: 250, price: 160 }, { name: 'Large', ml: 400, price: 200 }] },
      { name: 'Brownie', price: 120, diet: 'VEG', sold_out: true },
      { name: 'Masala Chai', price: 60, diet: 'VEG', is_available: false },
    ],
    food_ordering: {
      enabled: true,
      razorpay_integration_id: account?._id ?? null,
      tax_override: true,
      tax_mode: options.taxMode ?? 'INCLUSIVE',
      gst_pct: options.gstPct ?? 0,
    },
  });
  await putOnPlan(venue._id);
  const dish = (name: string) => venue.food_menu.find((each) => each.name === name)?._id.toHexString() ?? '';
  return {
    venueId: venue._id.toHexString(),
    ownerId: ownerId.toHexString(),
    owner: makeContext({ id: ownerId.toHexString(), roles: ['USER'] }),
    integrationId: account?._id ?? null,
    dishes: { cappuccino: dish('Cappuccino'), croissant: dish('Croissant'), coldBrew: dish('Cold Brew'), brownie: dish('Brownie'), chai: dish('Masala Chai') },
  };
}

export type PosVenue = Awaited<ReturnType<typeof makePosVenue>>;

/** The worked example's lines: two oat cappuccinos and a croissant. */
export const exampleLines = (venue: PosVenue) => [
  { dish_id: venue.dishes.cappuccino, qty: 2, modifiers: [{ group: 'Milk', option: 'Oat' }] },
  { dish_id: venue.dishes.croissant, qty: 1 },
];

export async function addStaff(venue: PosVenue, name: string, role: 'CASHIER' | 'MANAGER' | 'CHEF' | 'WAITER', pin?: string) {
  const staff = await Mutation.saveVenueStaffMember({}, { venue_id: venue.venueId, input: { name, role } }, venue.owner);
  if (pin) await Mutation.setVenueStaffPin({}, { venue_id: venue.venueId, input: { staff_id: staff.id, pin } }, venue.owner);
  return staff.id;
}

/**
 * A working till: a REGISTER device bound to "Counter 1", a manager and a
 * cashier with PINs, and a shift the cashier opened on the device with ₹2,000.
 */
export async function makeTill(venue: PosVenue, options: { managerApproval?: boolean; opening?: number } = {}) {
  const device = await pairDevice(venue, 'REGISTER', 'Counter phone');
  const register = await Mutation.saveVenueRegister(
    {},
    { venue_id: venue.venueId, input: { name: 'Counter 1', location: 'Front', device_id: device.deviceId, settings: { manager_approval: options.managerApproval ?? true } } },
    venue.owner
  );
  const managerId = await addStaff(venue, 'Meera', 'MANAGER', MANAGER_PIN);
  const cashierId = await addStaff(venue, 'Ravi', 'CASHIER', CASHIER_PIN);
  const shift = await Mutation.openVenueShift(
    {},
    { input: { register_id: register.id, client_op_id: op('open'), opening_cash_paise: options.opening ?? 200000, cashier: { staff_id: cashierId, pin: CASHIER_PIN } }, deviceSession: device.session },
    venue.owner
  );
  return { session: device.session, deviceId: device.deviceId, registerId: register.id, managerId, cashierId, shiftId: shift.id };
}

export type Till = Awaited<ReturnType<typeof makeTill>>;

/** The register's context: no Duncit session, only the device's. */
export const counter = () => makeContext(null);

export const managerApproval = (till: Till, pin = MANAGER_PIN) => ({ staff_id: till.managerId, pin });

/** A bill rung up on the till's device. */
export async function ringUp(venue: PosVenue, till: Till, lines: unknown[] = exampleLines(venue), extra: Record<string, unknown> = {}) {
  return Mutation.createVenuePosOrder(
    {},
    { input: { venue_id: venue.venueId, register_id: till.registerId, client_op_id: op('create'), type: 'TAKEAWAY', lines, ...extra }, deviceSession: till.session },
    counter()
  );
}

export async function payCash(till: Till, orderId: string, amount: number, tendered = amount) {
  return Mutation.recordVenuePosCashPayment({}, { input: { order_id: orderId, client_op_id: op('cash'), amount_paise: amount, tendered_paise: tendered }, deviceSession: till.session }, counter());
}

export async function initPosModels() {
  await Promise.all([VenuePosOrderModel.init(), VenueKotModel.init(), VenueShiftModel.init(), VenueRegisterModel.init(), VenueStaffModel.init(), VenuePosEventModel.init()]);
}
