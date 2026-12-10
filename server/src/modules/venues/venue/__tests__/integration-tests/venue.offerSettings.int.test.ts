/**
 * A venue's own booking-offer terms (Partners > Venue settings > Booking
 * offers): saved by its owner or staff, clamped, and resolved on every Venue
 * as the effective minimum and response time — the venue's own, else the
 * platform's default.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { venueService } from '../../venue.service';
import { venueResolvers } from '../../venue.resolver';
import { VenueModel } from '../../venue.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';

const ownerId = new Types.ObjectId().toString();

async function seedVenue(settings: Record<string, unknown> = {}) {
  const venue = await VenueModel.create({ owner_user_id: ownerId, status: 'APPROVED', is_active: true, venue_name: 'Loft', settings });
  return String(venue._id);
}

const {
  offer_min_guests: minGuests,
  offer_response_hours: responseHours,
  offer_min_business: minBusiness,
  offer_min_spend: minSpend,
  offer_free_booking: freeBooking,
  offer_auto_accept: autoAccept,
} = venueResolvers.Venue;

describe('saving the minimum spend (Fees & Minimum Spend)', () => {
  it('sets, keeps across other edits, and clears it', async () => {
    const id = await seedVenue();
    const set = await venueService.updateSettings(ownerId, false, id, { offers: { min_spend: 4500.5 } });
    expect(set.settings.offers.min_spend).toBe(4500.5);
    const other = await venueService.updateSettings(ownerId, false, id, { offers: { min_guests: 8 } });
    expect(other.settings.offers).toMatchObject({ min_guests: 8, min_spend: 4500.5 });
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.min_spend).toBe(4500.5);
    const cleared = await venueService.updateSettings(ownerId, false, id, { offers: { min_spend: 0 } });
    expect(cleared.settings.offers.min_spend).toBe(0);
  });

  it('refuses an unsound amount and keeps the stored one', async () => {
    const id = await seedVenue({ offers: { min_spend: 2000 } });
    await expect(venueService.updateSettings(ownerId, false, id, { offers: { min_spend: -1 } })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', field: 'min_spend' },
    });
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.min_spend).toBe(2000);
  });

  it('resolves on a Venue for Create Pod, and as none for a venue that set none', () => {
    expect(minSpend({ settings: { offers: { min_spend: 3200 } } })).toBe(3200);
    expect(minSpend({})).toBe(0);
  });
});

describe('auto-accepting offers that meet the minimums (Fees & Minimum Spend)', () => {
  const amounts = [{ model: 'PER_GUEST', amount: 200 }];
  const changeLog = (id: string) => EntityChangeLogModel.find({ entity_id: id, action: 'UPDATE', field: 'settings.offers.auto_accept' }).sort({ created_at: 1 }).lean();

  it('starts off, turns on and off, survives an edit that leaves it out, and logs every switch', async () => {
    const id = await seedVenue({ offers: { min_business: amounts } });
    expect((await venueService.updateSettings(ownerId, false, id, {})).settings.offers.auto_accept).toBe(false);
    // Nothing switched: nothing logged.
    expect(await changeLog(id)).toHaveLength(0);

    const on = await venueService.updateSettings(ownerId, false, id, { offers: { auto_accept: true } });
    expect(on.settings.offers.auto_accept).toBe(true);
    // An app from before the switch saves the rest and leaves it alone.
    const other = await venueService.updateSettings(ownerId, false, id, { offers: { min_guests: 6 } });
    expect(other.settings.offers).toMatchObject({ min_guests: 6, auto_accept: true });
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.auto_accept).toBe(true);
    const off = await venueService.updateSettings(ownerId, false, id, { offers: { auto_accept: false } });
    expect(off.settings.offers.auto_accept).toBe(false);

    // Who switched it, and both ways, stays in the venue's change log — and only that.
    const log = await changeLog(id);
    expect(log.map((row) => [row.field, row.old_value, row.new_value])).toEqual([
      ['settings.offers.auto_accept', 'false', 'true'],
      ['settings.offers.auto_accept', 'true', 'false'],
    ]);
  });

  it('refuses a switch that is not a true or false, and keeps the stored one', async () => {
    const id = await seedVenue({ offers: { min_business: amounts, auto_accept: true } });
    await expect(venueService.updateSettings(ownerId, false, id, { offers: { auto_accept: 'yes' } })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', field: 'auto_accept' },
    });
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.auto_accept).toBe(true);
  });

  it('can be changed by the owner or staff, never by anyone else', async () => {
    const id = await seedVenue();
    const staff = await venueService.updateSettings(String(new Types.ObjectId()), true, id, { offers: { auto_accept: true } });
    expect(staff.settings.offers.auto_accept).toBe(true);
    await expect(
      venueService.updateSettings(String(new Types.ObjectId()), false, id, { offers: { auto_accept: false } })
    ).rejects.toThrow();
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.auto_accept).toBe(true);
  });

  it('resolves on a Venue, and as off for a venue that never turned it on', () => {
    expect(autoAccept({ settings: { offers: { auto_accept: true } } })).toBe(true);
    expect(autoAccept({ settings: { offers: { auto_accept: false } } })).toBe(false);
    expect(autoAccept({})).toBe(false);
  });
});

describe('free bookings for initiatives (Fees & Minimum Spend)', () => {
  it('starts off, turns on and off, and survives an edit that leaves it out', async () => {
    const id = await seedVenue();
    expect((await venueService.updateSettings(ownerId, false, id, {})).settings.offers.free_booking).toBe(false);
    const on = await venueService.updateSettings(ownerId, false, id, { offers: { free_booking: true } });
    expect(on.settings.offers.free_booking).toBe(true);
    // An app from before the switch saves the rest and leaves it alone.
    const other = await venueService.updateSettings(ownerId, false, id, { offers: { min_guests: 6 } });
    expect(other.settings.offers).toMatchObject({ min_guests: 6, free_booking: true });
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.free_booking).toBe(true);
    const off = await venueService.updateSettings(ownerId, false, id, { offers: { free_booking: false } });
    expect(off.settings.offers.free_booking).toBe(false);
  });

  it('refuses a switch that is not a true or false, and keeps the stored one', async () => {
    const id = await seedVenue({ offers: { free_booking: true } });
    await expect(venueService.updateSettings(ownerId, false, id, { offers: { free_booking: 'yes' } })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', field: 'free_booking' },
    });
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.free_booking).toBe(true);
  });

  it('can be changed by the owner or staff, never by anyone else', async () => {
    const id = await seedVenue();
    const staff = await venueService.updateSettings(String(new Types.ObjectId()), true, id, { offers: { free_booking: true } });
    expect(staff.settings.offers.free_booking).toBe(true);
    await expect(
      venueService.updateSettings(String(new Types.ObjectId()), false, id, { offers: { free_booking: false } })
    ).rejects.toThrow();
    expect((await VenueModel.findById(id).lean())?.settings?.offers?.free_booking).toBe(true);
  });

  it('resolves on a Venue for Create Pod, and as closed for a venue that never turned it on', () => {
    expect(freeBooking({ settings: { offers: { free_booking: true } } })).toBe(true);
    expect(freeBooking({ settings: { offers: { free_booking: false } } })).toBe(false);
    expect(freeBooking({})).toBe(false);
  });
});

describe('saving booking-offer settings', () => {
  it('starts every venue on the platform defaults (0), with no business amounts', async () => {
    const id = await seedVenue();
    const venue = await venueService.updateSettings(ownerId, false, id, {});
    expect(venue.settings.offers).toEqual({ min_guests: 0, response_hours: 0, min_business: [], min_spend: 0, free_booking: false, auto_accept: false });
  });

  it("saves the owner's minimum and response time, clamped, leaving the rest of the settings as they were", async () => {
    const id = await seedVenue({ weekly_off_days: [1] });
    const venue = await venueService.updateSettings(ownerId, false, id, { offers: { min_guests: 10, response_hours: 6 } });
    expect(venue.settings.offers).toEqual({ min_guests: 10, response_hours: 6, min_business: [], min_spend: 0, free_booking: false, auto_accept: false });
    expect(venue.settings.weekly_off_days).toEqual([1]);

    const clamped = await venueService.updateSettings(ownerId, false, id, { offers: { min_guests: 99_999, response_hours: -5 } });
    expect(clamped.settings.offers).toEqual({ min_guests: 1000, response_hours: 0, min_business: [], min_spend: 0, free_booking: false, auto_accept: false });

    const partial = await venueService.updateSettings(ownerId, false, id, { offers: { response_hours: 48 } });
    expect(partial.settings.offers).toEqual({ min_guests: 1000, response_hours: 48, min_business: [], min_spend: 0, free_booking: false, auto_accept: false });
  });

  it('saves the business the venue hopes for, keeps it through an edit that leaves it out, and reads it back', async () => {
    const id = await seedVenue();
    const saved = await venueService.updateSettings(ownerId, false, id, {
      offers: { min_business: [{ model: 'FLAT', amount: 12_000 }, { model: 'PER_GUEST', amount: 450.456 }] },
    });
    const amounts = [
      { model: 'PER_GUEST', amount: 450.46 },
      { model: 'FLAT', amount: 12_000 },
    ];
    expect(saved.settings.offers.min_business).toEqual(amounts);

    const edited = await venueService.updateSettings(ownerId, false, id, { offers: { min_guests: 5 } });
    expect(edited.settings.offers).toEqual({ min_guests: 5, response_hours: 0, min_business: amounts, min_spend: 0, free_booking: false, auto_accept: false });
    const stored = await VenueModel.findById(id).lean();
    expect(stored?.settings?.offers?.min_business).toEqual(amounts);
  });

  it('refuses amounts that are not sound and leaves what was stored', async () => {
    const id = await seedVenue({ offers: { min_guests: 0, response_hours: 0, min_business: [{ model: 'PER_HOUR', amount: 300 }] } });
    await expect(
      venueService.updateSettings(ownerId, false, id, { offers: { min_business: [{ model: 'PER_HOUR', amount: 0 }] } })
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT', field: 'min_business' } });
    await expect(venueService.updateSettings(ownerId, false, id, { offers: { min_business: [] } })).rejects.toThrow(
      'Add the business you expect from at least one booking type'
    );
    const stored = await VenueModel.findById(id).lean();
    expect(stored?.settings?.offers?.min_business).toEqual([{ model: 'PER_HOUR', amount: 300 }]);
  });

  it('lets staff save them for any venue, and nobody else', async () => {
    const id = await seedVenue();
    const staff = await venueService.updateSettings(String(new Types.ObjectId()), true, id, { offers: { min_guests: 4 } });
    expect(staff.settings.offers.min_guests).toBe(4);
    await expect(venueService.updateSettings(String(new Types.ObjectId()), false, id, { offers: { min_guests: 2 } })).rejects.toThrow(
      'Not your venue'
    );
  });
});

describe('the effective terms on a Venue', () => {
  it("are the venue's own, else the platform's", async () => {
    await settingsService.updateAppSettings({ venue_offer_min_guests_default: 7, venue_offer_response_hours_default: 36 });
    const ctx = makeContext({ id: ownerId });
    const own = { settings: { offers: { min_guests: 3, response_hours: 0 } } };
    await expect(minGuests(own, {}, ctx)).resolves.toBe(3);
    await expect(responseHours(own, {}, ctx)).resolves.toBe(36);
    // A shaped venue without settings reads the platform's.
    await expect(minGuests({}, {}, ctx)).resolves.toBe(7);
  });

  it('carry the business the venue hopes for as a guide, and none for a venue that set none', () => {
    const own = { settings: { offers: { min_guests: 0, response_hours: 0, min_business: [{ model: 'PER_HOUR' as const, amount: 800 }] } } };
    expect(minBusiness(own)).toEqual([{ model: 'PER_HOUR', amount: 800 }]);
    expect(minBusiness({})).toEqual([]);
  });
});
