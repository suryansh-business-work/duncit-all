/**
 * A venue's own venue-offer pricing switches (setVenuePricingInclusion): who
 * may set them — the staff who set its deductions, never the venue's owner —
 * what each input writes, and the change log entry every change leaves.
 */
import { Types } from 'mongoose';
import { makeContext, type TokenUser } from '@test/harness';
import { requestIdentity } from '@observability/requestIdentity';
import { resolvePricingInclusion } from '@modules/finance/finance/pricingInclusion';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';
import { venueResolvers } from '../../venue.resolver';
import { VenueModel } from '../../venue.model';

// The first write in a fresh database creates the change log's collection and indexes.
jest.setTimeout(30_000);

const ownerId = new Types.ObjectId().toHexString();
const FORBIDDEN = { extensions: { code: 'FORBIDDEN' } };
const BAD_INPUT = { extensions: { code: 'BAD_USER_INPUT' } };

async function seedVenue(own: Record<string, boolean | null> = {}) {
  const venue = await VenueModel.create({ owner_user_id: ownerId, status: 'APPROVED', is_active: true, venue_name: 'Loft', ...own });
  return String(venue._id);
}

const set = (venueId: string, user: TokenUser | null, input: Record<string, unknown> = { venue_gst_inclusive: false }) =>
  venueResolvers.Mutation.setVenuePricingInclusion(undefined, { venue_doc_id: venueId, input }, makeContext(user));

const stored = async (id: string) =>
  VenueModel.findById(id).select('venue_gst_inclusive venue_commission_inclusive').lean<{
    venue_gst_inclusive: boolean | null;
    venue_commission_inclusive: boolean | null;
  }>();

const staff: TokenUser = { roles: ['FINANCE_MANAGER'] };

/** Waits for the fire-and-forget change log entry of an update to one field. */
async function logFor(venueId: string, field: string) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const row = await EntityChangeLogModel.findOne({ entity_id: venueId, field, action: 'UPDATE' }).lean();
    if (row) return row;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`No change log entry for ${field}`);
}

describe('setVenuePricingInclusion', () => {
  it("writes the switches it is sent, leaves the other alone and answers the venue", async () => {
    const id = await seedVenue();
    await expect(set(id, staff)).resolves.toMatchObject({ venue_gst_inclusive: false, venue_commission_inclusive: null });
    await expect(set(id, staff, { venue_commission_inclusive: true })).resolves.toMatchObject({
      venue_gst_inclusive: false,
      venue_commission_inclusive: true,
    });
    expect(await stored(id)).toMatchObject({ venue_gst_inclusive: false, venue_commission_inclusive: true });
  });

  it("prices the venue's next offers by what it saved, and null hands a switch back to Finance's default", async () => {
    const id = await seedVenue();
    await set(id, staff, { venue_gst_inclusive: false, venue_commission_inclusive: false });
    await expect(resolvePricingInclusion({ venueId: id })).resolves.toEqual({ gst_inclusive: false, commission_inclusive: false });
    await set(id, staff, { venue_gst_inclusive: null });
    expect(await stored(id)).toMatchObject({ venue_gst_inclusive: null, venue_commission_inclusive: false });
    await expect(resolvePricingInclusion({ venueId: id })).resolves.toEqual({ gst_inclusive: true, commission_inclusive: false });
  });

  it("refuses the venue's own owner with the reason an older app shows, and changes nothing", async () => {
    const id = await seedVenue({ venue_gst_inclusive: true });
    await expect(set(id, { id: ownerId, roles: ['VENUE_OWNER'] })).rejects.toMatchObject({
      message: 'Venue offer pricing is now set by the Duncit team. Contact support to change it.',
      ...FORBIDDEN,
    });
    expect(await stored(id)).toMatchObject({ venue_gst_inclusive: true });
  });

  it.each([['USER'], ['HOST'], ['VENUE_OWNER'], ['ALL_VENUES_ACCESS'], ['FINANCE_USER']])(
    'refuses %s at the door, before the input is even read',
    async (role) => {
      const id = await seedVenue();
      await expect(set(id, { id: ownerId, roles: [role] })).rejects.toMatchObject(FORBIDDEN);
      await expect(set(id, { roles: [role] }, {})).rejects.toMatchObject(FORBIDDEN);
      expect(await stored(id)).toMatchObject({ venue_gst_inclusive: null });
    }
  );

  it('refuses a caller who is not signed in', async () => {
    const id = await seedVenue();
    await expect(set(id, null)).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
  });

  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'ONBOARDING_MANAGER', 'FINANCE_MANAGER'])(
    "lets %s set any venue's switches",
    async (role) => {
      const id = await seedVenue();
      await expect(set(id, { roles: [role] }, { venue_commission_inclusive: false })).resolves.toMatchObject({
        venue_commission_inclusive: false,
      });
      expect(await stored(id)).toMatchObject({ venue_gst_inclusive: null, venue_commission_inclusive: false });
    }
  );

  it('refuses a malformed venue id, an unknown venue and an input that changes nothing or is not a switch value', async () => {
    await expect(set('not-an-id', staff)).rejects.toMatchObject(BAD_INPUT);
    await expect(set(new Types.ObjectId().toHexString(), staff)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const id = await seedVenue({ venue_commission_inclusive: true });
    await expect(set(id, staff, {})).rejects.toMatchObject(BAD_INPUT);
    await expect(set(id, staff, { venue_commission_inclusive: 'off' })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', field: 'venue_commission_inclusive' },
    });
    expect(await stored(id)).toMatchObject({ venue_commission_inclusive: true });
  });

  it("logs the change as an admin's, with what it was and what it became", async () => {
    const id = await seedVenue({ venue_gst_inclusive: true });
    const staffId = new Types.ObjectId().toHexString();
    await requestIdentity.run({ user: { id: staffId } }, () => set(id, { id: staffId, roles: ['FINANCE_MANAGER'] }));
    expect(await logFor(id, 'venue_gst_inclusive')).toMatchObject({
      entity_type: 'VENUE',
      field_label: 'Offer Price Includes Venue GST',
      old_value: 'true',
      new_value: 'false',
      action: 'UPDATE',
      actor_type: 'ADMIN',
    });
  });
});
