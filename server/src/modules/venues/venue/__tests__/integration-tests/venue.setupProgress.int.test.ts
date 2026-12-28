/** Setup progress on the venue its owner reads, and the type an approved venue may still pick once. */
import { Types } from 'mongoose';
import { venueService } from '../../venue.service';
import { VenueModel } from '../../venue.model';

const seedVenue = async (extra: Record<string, unknown> = {}) => {
  const owner = new Types.ObjectId();
  const venue = await VenueModel.create({
    owner_user_id: owner,
    status: 'APPROVED',
    is_active: true,
    venue_name: 'Turf One',
    ...extra,
  });
  return { ownerId: String(owner), venueId: String(venue._id) };
};

describe('setup_progress', () => {
  it('moves up when the owner sets the type and spaces', async () => {
    const { ownerId, venueId } = await seedVenue();
    const before = await venueService.updateSetup(ownerId, venueId, { amenities: [] });
    expect(before.setup_progress).toMatchObject({ percent: 0, ready: false });

    const after = await venueService.updateSetup(ownerId, venueId, {
      venue_type: 'Sports Turf',
      capacity_items: [{ label: 'Main turf', capacity: 22 }],
    });
    expect(after.setup_progress?.sections.find((section) => section.key === 'TYPE_CAPACITY')).toEqual({
      key: 'TYPE_CAPACITY',
      required: true,
      done: 2,
      total: 2,
      missing: [],
    });
    expect(after.setup_progress?.percent).toBe(15);
  });

  it('is never on the public venue', async () => {
    const { venueId } = await seedVenue();
    const pub = await venueService.getPublicById(venueId);
    expect(pub).toMatchObject({ venue_name: 'Turf One', setup_progress: null });
  });
});

describe('the type of an approved venue', () => {
  it('can be picked when it was never set, and is fixed from then on', async () => {
    const { ownerId, venueId } = await seedVenue({ venue_type: '' });

    await expect(venueService.updateSetup(ownerId, venueId, { venue_type: 'Sports Turf' })).resolves.toMatchObject({
      venue_type: 'Sports Turf',
    });
    await expect(venueService.updateSetup(ownerId, venueId, { venue_type: 'Studio' })).rejects.toThrow(
      'The venue type cannot be changed after approval',
    );
    expect((await VenueModel.findById(venueId))?.venue_type).toBe('Sports Turf');
  });
});
