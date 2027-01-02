/**
 * A venue's GST declaration through the real service: what each save path
 * accepts, refuses and stores, and what it does to the food tax and the rent
 * GST read off the venue.
 */
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/venues/autoExtend/autoExtend.service', () => ({
  autoExtendService: { runForVenue: jest.fn().mockResolvedValue(undefined) },
}));

import { Types } from 'mongoose';
import { LocationModel } from '@modules/platform/location/location.model';
import { getVenueTaxRates } from '@modules/finance/finance/foodTaxDefaults';
import { venueService } from '../../venue.service';
import { venueResolvers } from '../../venue.resolver';
import { VenueModel } from '../../venue.model';

const GSTIN = '27AAAAA0000A1Z5';
const hotel = { registration: 'REGISTERED', category: 'HOTEL', room_tariff: 9000 };
const owner = String(new Types.ObjectId());

const seedVenue = async (over: Record<string, unknown> = {}) =>
  VenueModel.create({ owner_user_id: owner, step_completed: 1, venue_name: 'Grand', ...over });

const storedOf = async (id: unknown) => VenueModel.findById(id).lean();

describe('step 2', () => {
  it('stores the GSTIN upper-cased with the declaration', async () => {
    const venue = await seedVenue();
    const out = await venueService.submitStep2(owner, { gstin: GSTIN.toLowerCase(), tax_profile: hotel }, String(venue._id));
    expect(out.gstin).toBe(GSTIN);
    expect(out.tax_profile).toEqual({ ...hotel, specified_premises_opted_in: false });
  });

  it('refuses a malformed GSTIN and an incomplete declaration, writing neither', async () => {
    const venue = await seedVenue();
    await expect(venueService.submitStep2(owner, { gstin: 'nope' }, String(venue._id))).rejects.toThrow('valid 15-character GSTIN');
    await expect(
      venueService.submitStep2(owner, { gstin: GSTIN, tax_profile: { ...hotel, room_tariff: null } }, String(venue._id))
    ).rejects.toThrow('highest room rate');
    expect(await storedOf(venue._id)).toMatchObject({ gstin: '', tax_profile: null });
  });
});

describe('a venue saved without a declaration', () => {
  it('reads as none', async () => {
    const venue = await seedVenue({ gstin: GSTIN });
    const out = await venueService.submitStep2(owner, {}, String(venue._id));
    expect(out.tax_profile).toBeNull();
  });
});

describe('admin create and update', () => {
  const step3 = { owner_name: 'Asha', owner_email: 'asha@example.com', owner_phone: '+910000000000' };
  const seedPune = () =>
    LocationModel.create({
      location_id: 'pune',
      location_name: 'Pune',
      country: 'India',
      country_code: 'IN',
      state: 'Maharashtra',
      state_code: 'MH',
      city: 'Pune',
      location_image: 'https://img.example.test/pune.jpg',
      location_pincode: '411001',
      location_zones: [],
    });
  const create = (step2: Record<string, unknown>) =>
    venueService.adminCreate({ ownerUserId: owner, step1: { city: 'Pune', venue_name: 'Grand' }, step2, step3, actorId: owner });

  it('creates no venue at all when the declaration is refused', async () => {
    await seedPune();
    await expect(create({ gstin: '', tax_profile: hotel })).rejects.toThrow('Add the venue GSTIN');
    await expect(create({ gstin: '27AAAAA' })).rejects.toThrow('valid 15-character GSTIN');
    expect(await VenueModel.countDocuments()).toBe(0);
  });

  it('stores the declaration, and an edit that sends none keeps it', async () => {
    await seedPune();
    const made = await create({ gstin: GSTIN, tax_profile: hotel });
    expect(made.tax_profile).toMatchObject(hotel);
    const edit = (step2: Record<string, unknown>) =>
      // Step 1 is always sent whole by the console: an edit names the venue's location again.
      venueService.adminUpdate(made.id, { step1: { city: 'Pune' }, step2, step3, actorId: owner });
    expect((await edit({})).tax_profile).toMatchObject(hotel);
    const changed = await edit({ tax_profile: { registration: 'COMPOSITION', category: 'RESTAURANT' } });
    expect(changed.tax_profile).toMatchObject({ registration: 'COMPOSITION', category: 'RESTAURANT', room_tariff: null });
  });
});

describe('the food tax the venue is read with', () => {
  const taxOf = async (venueId: unknown) => {
    const venue = await venueService.getById(String(venueId));
    const parent = venue!.food_ordering as Parameters<typeof venueResolvers.VenueFoodOrdering.gst_pct>[0];
    return venueResolvers.VenueFoodOrdering.gst_pct(parent, undefined, {} as never);
  };

  it('is the specified premises rate for a hotel above the threshold, and none on composition', async () => {
    const venue = await seedVenue({ gstin: GSTIN, status: 'APPROVED' });
    expect(await taxOf(venue._id)).toBe(5);
    await VenueModel.updateOne({ _id: venue._id }, { $set: { tax_profile: hotel } });
    expect(await taxOf(venue._id)).toBe(18);
    await VenueModel.updateOne({ _id: venue._id }, { $set: { 'tax_profile.registration': 'COMPOSITION' } });
    expect(await taxOf(venue._id)).toBe(0);
  });

  it('names the rates the venue forms state', async () => {
    const rates = { standard_food_gst_pct: 5, specified_premises_gst_pct: 18, tariff_threshold: 7500 };
    expect(await getVenueTaxRates()).toEqual(rates);
    expect(await venueResolvers.VenueRegistrationConfig.tax_rates()).toEqual(rates);
  });
});
