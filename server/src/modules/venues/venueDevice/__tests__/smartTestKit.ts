import type { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { invalidateFeatureFlagCache } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueFoodOrderModel, type FoodPaymentStatus } from '@modules/venues/venueFood/venueFoodOrder.model';
import { makeContext } from '@test/harness';
import type { VenueDeviceRole } from '../venueDevice.constants';
import { venueDeviceResolvers } from '../venueDevice.resolver';

/**
 * What the Venue Smart suites share: every Venue Smart flag switched on (a key
 * with no row is off), a venue with its owner, a device paired the way a
 * phone pairs, and the code and message a refused call was refused with.
 */

export async function setVenueSmartFlags(enabled: boolean, keys: readonly string[] = Object.values(VENUE_SMART_FLAG)) {
  await FeatureFlagModel.bulkWrite(
    keys.map((key) => ({
      updateOne: { filter: { key }, update: { $set: { name: key, enabled, is_system: true, parent_key: null } }, upsert: true },
    }))
  );
  invalidateFeatureFlagCache();
}

export async function makeVenue(name = 'Brew Lab') {
  const ownerId = new Types.ObjectId().toHexString();
  const venue = await VenueModel.create({
    owner_user_id: new Types.ObjectId(ownerId),
    venue_name: name,
    status: 'APPROVED',
    is_active: true,
    address_line1: '12 MG Road',
    locality: 'Hazratganj',
    city: 'Lucknow',
  });
  return { venueId: venue._id.toHexString(), ownerId, owner: makeContext({ id: ownerId, roles: ['USER'] }) };
}

export type SmartVenue = Awaited<ReturnType<typeof makeVenue>>;

export const guest = (): GraphQLContext => makeContext(null);

/** A device paired the way a phone pairs it: the owner makes a code, the phone accepts it. */
export async function pairDevice(venue: SmartVenue, role: VenueDeviceRole, name = `${role.toLowerCase()} phone`) {
  const made = await venueDeviceResolvers.Mutation.createVenuePairingCode({}, { input: { venue_id: venue.venueId, role, device_name: name } }, venue.owner);
  const joined = await venueDeviceResolvers.Mutation.acceptVenuePairing({}, { code: made.code, device: { platform: 'ANDROID', model: 'Pixel 8' } }, guest());
  return { session: joined.device_session, deviceId: joined.device.id };
}

let orderSeq = 0;

/** A guest's food order at a table, the way the menu page leaves it. */
export async function seedFoodOrder(venueId: string, tableLabel: string, options: { payment?: FoodPaymentStatus; paidAt?: Date | null; createdAt?: Date } = {}) {
  orderSeq += 1;
  const order = await VenueFoodOrderModel.create({
    order_no: `FOOD-S${orderSeq}`,
    venue_id: new Types.ObjectId(venueId),
    venue_name: 'Brew Lab',
    customer_name: 'Asha Rao',
    customer_phone: '9876543210',
    table_label: tableLabel,
    lines: [{ item_id: new Types.ObjectId(), name: 'Cold coffee', diet: 'VEG', unit_paise: 18000, quantity: 1, line_paise: 18000 }],
    subtotal_paise: 18000,
    total_paise: 18000,
    payment_status: options.payment ?? 'PAID',
    paid_at: options.paidAt === undefined ? new Date() : options.paidAt,
    razorpay_integration_id: new Types.ObjectId(),
    client_key: `smart-client-${orderSeq}-${new Types.ObjectId().toHexString()}`,
    access_key: 'guest-access-key',
  });
  if (options.createdAt) await VenueFoodOrderModel.collection.updateOne({ _id: order._id }, { $set: { created_at: options.createdAt } });
  return order;
}

export interface Refusal {
  code: unknown;
  message: string;
  fields?: unknown;
}

/** What a refused call was refused with. */
export async function refusal(run: () => Promise<unknown> | unknown): Promise<Refusal> {
  try {
    await run();
  } catch (error) {
    const refused = error as GraphQLError;
    return { code: refused.extensions?.code, message: refused.message, fields: refused.extensions?.fields };
  }
  throw new Error('Expected the call to be refused');
}
