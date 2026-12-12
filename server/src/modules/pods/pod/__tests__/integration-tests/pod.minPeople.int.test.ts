/**
 * A pod's minimum people against a real Mongo: the activity's min_pax, the
 * venue's minimum guests (its own, else the platform default) and the pod's
 * own minimum paid guests — the highest one wins and names its rule. The
 * platform default is the only fake: it lives in the settings singleton.
 */
import { Types } from 'mongoose';

jest.mock('@modules/platform/settings/settings.service', () => ({
  settingsService: { getVenueOfferDefaults: jest.fn() },
}));

import { settingsService } from '@modules/platform/settings/settings.service';
import { CategoryModel } from '@modules/pods/category/category.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { pickMinPeople, podMinPeople } from '../../pod.minPeople';

const defaults = settingsService.getVenueOfferDefaults as jest.Mock;
const oid = () => new Types.ObjectId();
/** A unique slug per row: categories and clubs carry unique slug indexes. */
const slug = () => `s-${new Types.ObjectId().toHexString()}`;

beforeEach(() => {
  defaults.mockResolvedValue({ min_guests: 2, response_hours: 24 });
});

async function seedClub(minPax: number | null) {
  const sub = oid();
  await CategoryModel.collection.insertOne({ _id: sub, name: 'Social IRL', slug: slug(), level: 'SUB', ...(minPax === null ? {} : { min_pax: minPax }) });
  const club = oid();
  await ClubModel.collection.insertOne({ _id: club, club_id: slug(), club_name: 'Who Even Are We?', category_id: sub });
  return String(club);
}

async function seedVenue(minGuests: number) {
  const venue = oid();
  await VenueModel.collection.insertOne({ _id: venue, venue_name: 'Janeshwar Mishra Park', settings: { offers: { min_guests: minGuests } } });
  return String(venue);
}

describe('podMinPeople', () => {
  it("uses the venue's minimum guests over a lower activity minimum (the park asking for 8)", async () => {
    const pod = { club_id: await seedClub(3), venue_id: await seedVenue(8), pod_mode: 'PHYSICAL', min_paid_guests: null };
    expect(await podMinPeople({}, pod)).toEqual({ min_people: 8, source: 'VENUE' });
  });

  it("keeps the activity's minimum when it is the highest", async () => {
    const pod = { club_id: await seedClub(6), venue_id: await seedVenue(4) };
    expect(await podMinPeople({}, pod)).toEqual({ min_people: 6, source: 'ACTIVITY' });
  });

  it('falls back to the platform default for a venue that set no minimum of its own', async () => {
    defaults.mockResolvedValue({ min_guests: 5, response_hours: 24 });
    const pod = { club_id: await seedClub(3), venue_id: await seedVenue(0) };
    expect(await podMinPeople({}, pod)).toEqual({ min_people: 5, source: 'VENUE' });
  });

  it('reads a venue that never saved its offer settings as the platform default', async () => {
    defaults.mockResolvedValue({ min_guests: 4, response_hours: 24 });
    const venue = oid();
    await VenueModel.collection.insertOne({ _id: venue, venue_name: 'Old venue' });
    expect(await podMinPeople({}, { club_id: await seedClub(3), venue_id: String(venue) })).toEqual({ min_people: 4, source: 'VENUE' });
  });

  it("counts the host's seat on top of the pod's own minimum paid guests", async () => {
    const pod = { club_id: await seedClub(3), venue_id: await seedVenue(8), min_paid_guests: 9 };
    expect(await podMinPeople({}, pod)).toEqual({ min_people: 10, source: 'POD' });
  });

  it('ignores the venue for an online pod', async () => {
    const pod = { club_id: await seedClub(3), venue_id: await seedVenue(8), pod_mode: 'VIRTUAL' };
    expect(await podMinPeople({}, pod)).toEqual({ min_people: 3, source: 'ACTIVITY' });
  });

  it('is 0 with no rule: no club, no venue, unknown or malformed ids, a club without an activity', async () => {
    expect(await podMinPeople({}, {})).toEqual({ min_people: 0, source: null });
    expect(await podMinPeople({}, { club_id: 'nope', venue_id: 'nope' })).toEqual({ min_people: 0, source: null });
    expect(await podMinPeople({}, { club_id: String(oid()), venue_id: String(oid()) })).toEqual({ min_people: 0, source: null });
    const bare = oid();
    await ClubModel.collection.insertOne({ _id: bare, club_id: slug(), club_name: 'No activity' });
    expect(await podMinPeople({}, { club_id: String(bare) })).toEqual({ min_people: 0, source: null });
    expect(await podMinPeople({}, { club_id: await seedClub(null) })).toEqual({ min_people: 0, source: null });
  });

  it('reads each collection once for a whole page, and once per pod however many fields ask', async () => {
    const club = await seedClub(3);
    const venue = await seedVenue(8);
    const venueReads = jest.spyOn(VenueModel, 'find');
    const categoryReads = jest.spyOn(CategoryModel, 'find');
    const carrier = {};
    const pods = [{ club_id: club, venue_id: venue }, { club_id: club, venue_id: venue }];
    const first = await Promise.all(pods.map((pod) => podMinPeople(carrier, pod)));
    expect(first).toEqual([{ min_people: 8, source: 'VENUE' }, { min_people: 8, source: 'VENUE' }]);
    expect(await podMinPeople(carrier, pods[0])).toBe(await podMinPeople(carrier, pods[0]));
    expect(venueReads).toHaveBeenCalledTimes(1);
    expect(categoryReads).toHaveBeenCalledTimes(1);
    expect(defaults).toHaveBeenCalledTimes(1);
    venueReads.mockRestore();
    categoryReads.mockRestore();
  });
});

describe('pickMinPeople', () => {
  it('picks the highest floor and names its rule', () => {
    expect(pickMinPeople({ activity: 3, venue: 8, paidGuests: 0 })).toEqual({ min_people: 8, source: 'VENUE' });
    expect(pickMinPeople({ activity: 3, venue: 2, paidGuests: 4 })).toEqual({ min_people: 5, source: 'POD' });
    expect(pickMinPeople({ activity: 7, venue: 2, paidGuests: 1 })).toEqual({ min_people: 7, source: 'ACTIVITY' });
  });

  it("names the pod's and the venue's own terms before the activity on a tie", () => {
    expect(pickMinPeople({ activity: 8, venue: 8, paidGuests: 7 })).toEqual({ min_people: 8, source: 'POD' });
    expect(pickMinPeople({ activity: 8, venue: 8, paidGuests: 0 })).toEqual({ min_people: 8, source: 'VENUE' });
  });

  it('treats negative, fractional and non-numeric values as whole numbers or nothing', () => {
    expect(pickMinPeople({ activity: -4, venue: Number.NaN, paidGuests: -1 })).toEqual({ min_people: 0, source: null });
    expect(pickMinPeople({ activity: 3.9, venue: 0, paidGuests: 0 })).toEqual({ min_people: 3, source: 'ACTIVITY' });
  });
});
