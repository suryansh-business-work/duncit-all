/**
 * Duncit's own feedback on a venue, against the in-memory database: who may
 * give it (a person Duncit saw check in there), one per visit, the complaint a
 * low rating opens, and the public Duncit rating.
 */
import { Types } from 'mongoose';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { seedFoodOrder } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { logs } from '@observability/log';
import { venueFeedbackService } from '../../reputation.feedbackService';
import { VenueFeedbackModel } from '../../venueFeedback.model';
import { VenueReputationSettingsModel } from '../../venueReputationSettings.model';
import { attendedPod, guest, hex, makeVenue, member, refusal, seedBareFeedback, seedFeedback, setVenueSmartFlags } from '../reputationTestKit';

let notify: jest.SpyInstance;

beforeEach(async () => {
  await setVenueSmartFlags(true);
  notify = jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
});

afterEach(() => jest.restoreAllMocks());

const input = (venueId: string, experienceId: string, over: Record<string, unknown> = {}) => ({
  venueId,
  experience: 'ATTENDANCE',
  experienceId,
  overall: 4,
  ...over,
});

describe('what a person may rate', () => {
  it('lists the pods they checked in to at this venue in the last 60 days, newest first, with the categories it asks', async () => {
    const venue = await makeVenue();
    const userId = hex();
    const recent = await attendedPod(venue.venueId, userId, { daysAgo: 1, title: 'Jam night' });
    const older = await attendedPod(venue.venueId, userId, { daysAgo: 30, title: 'Quiz' });
    // Too old, not checked in, deleted, or at another venue: none of these count.
    await attendedPod(venue.venueId, userId, { daysAgo: 61 });
    await attendedPod(venue.venueId, userId, { status: 'VALID' });
    await attendedPod(venue.venueId, userId, { deleted: true });
    await attendedPod((await makeVenue('Other')).venueId, userId);

    const mine = await venueFeedbackService.mine(member(userId), venue.venueId);

    expect(mine.venue_id).toBe(venue.venueId);
    expect(mine.eligible.map((each) => [each.experience, each.experience_id, each.title])).toEqual([
      ['ATTENDANCE', recent, 'Jam night'],
      ['ATTENDANCE', older, 'Quiz'],
    ]);
    expect(mine.eligible[0].at).toEqual(expect.any(String));
    // A venue that serves no food is never asked about it.
    expect(mine.categories).toEqual(['SERVICE', 'CLEANLINESS', 'AMBIENCE', 'VALUE', 'ACCESSIBILITY']);
    expect(mine.given).toEqual([]);
  });

  it('asks about food at a venue that serves it, and lists nothing for someone who never checked in', async () => {
    const venue = await makeVenue();
    await VenueModel.updateOne({ _id: venue.venueId }, { offers_food: true });
    const mine = await venueFeedbackService.mine(member(), venue.venueId);
    expect(mine.categories[0]).toBe('FOOD_BEVERAGE');
    expect(mine.eligible).toEqual([]);
  });

  it('is refused signed out, for a closed venue and for a bad id', async () => {
    const venue = await makeVenue();
    expect((await refusal(() => venueFeedbackService.mine(guest(), venue.venueId))).code).toBe('UNAUTHENTICATED');
    await VenueModel.updateOne({ _id: venue.venueId }, { is_active: false });
    expect(await refusal(() => venueFeedbackService.mine(member(), venue.venueId))).toMatchObject({ code: 'NOT_FOUND', message: 'Venue not found' });
    expect((await refusal(() => venueFeedbackService.mine(member(), 'nope'))).code).toBe('BAD_USER_INPUT');
  });
});

describe('giving feedback', () => {
  it('saves it for a pod the person checked in to, drops categories the venue does not ask, and shows it back', async () => {
    const venue = await makeVenue();
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    const saved = await venueFeedbackService.submit(
      member(userId),
      input(venue.venueId, podId, { overall: 5, categories: { SERVICE: 5, FOOD_BEVERAGE: 4 }, comment: ' Lovely ', tags: ['music'], followUpConsent: true })
    );
    expect(saved).toMatchObject({
      venue_id: venue.venueId,
      experience: 'ATTENDANCE',
      experience_id: podId,
      overall: 5,
      categories: [{ category: 'SERVICE', rating: 5 }],
      comment: 'Lovely',
      tags: ['music'],
      follow_up_consent: true,
    });
    expect(saved.created_at).toEqual(expect.any(String));
    const row = await VenueFeedbackModel.findById(saved.id).lean();
    expect(row).toMatchObject({ dedupe_key: `${userId}:ATTENDANCE:${podId}`, complaint: null });
    expect(notify).not.toHaveBeenCalled();
    expect((await venueFeedbackService.mine(member(userId), venue.venueId)).given).toHaveLength(1);
  });

  it('edits the same feedback on a second submit, keeping one row per visit', async () => {
    const venue = await makeVenue();
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    const first = await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { comment: 'Good' }));
    const second = await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 3 }));
    expect(second.id).toBe(first.id);
    expect(second).toMatchObject({ overall: 3, comment: '', tags: [], follow_up_consent: false });
    expect(await VenueFeedbackModel.countDocuments()).toBe(1);
  });

  it('opens a complaint for 2 stars or less and tells the owner once', async () => {
    const venue = await makeVenue('Brew Lab');
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 2, comment: 'Cold food' }));
    expect((await VenueFeedbackModel.findOne().lean())?.complaint).toMatchObject({ status: 'OPEN', assignee: '', notes: [], resolved_at: null });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'USER', target_user_ids: [venue.ownerId], title: 'Brew Lab: new 2-star feedback', link_url: '/venues/smart/reputation' })
    );

    // Editing it keeps the complaint as staff left it, and does not notify again.
    await VenueFeedbackModel.updateOne({}, { 'complaint.status': 'IN_PROGRESS' });
    await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 1 }));
    expect((await VenueFeedbackModel.findOne().lean())?.complaint?.status).toBe('IN_PROGRESS');
    // Raising the rating later keeps the complaint open for the venue to close.
    await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 5 }));
    expect((await VenueFeedbackModel.findOne().lean())?.complaint?.status).toBe('IN_PROGRESS');
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('opens a complaint when a good rating is lowered later', async () => {
    const venue = await makeVenue();
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 4 }));
    await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 1 }));
    expect((await VenueFeedbackModel.findOne().lean())?.complaint?.status).toBe('OPEN');
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('opens no complaint where the venue switched complaints off', async () => {
    const venue = await makeVenue();
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, complaints_enabled: false });
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 1 }));
    expect((await VenueFeedbackModel.findOne().lean())?.complaint).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps the feedback when the owner cannot be told, and logs why', async () => {
    notify.mockRejectedValue(new Error('push down'));
    const warn = jest.spyOn(logs.server, 'warn');
    const venue = await makeVenue();
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    const saved = await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 1 }));
    expect(saved.overall).toBe(1);
    expect(warn).toHaveBeenCalledWith('venue-reputation', 'complaint.notify', { error: expect.any(Error) });
  });

  it('is refused for a visit the person did not check in to, one at another venue, or one too long ago', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other');
    const userId = hex();
    const notCheckedIn = await attendedPod(venue.venueId, userId, { status: 'VALID' });
    const elsewhere = await attendedPod(other.venueId, userId);
    const tooOld = await attendedPod(venue.venueId, userId, { daysAgo: 61 });
    const someoneElses = await attendedPod(venue.venueId, hex());
    for (const podId of [notCheckedIn, elsewhere, tooOld, someoneElses]) {
      expect(await refusal(() => venueFeedbackService.submit(member(userId), input(venue.venueId, podId)))).toMatchObject({
        code: 'FORBIDDEN',
        message: 'You can give feedback only on a visit you checked in to in the last 60 days',
      });
    }
    expect(await VenueFeedbackModel.countDocuments()).toBe(0);
  });

  it('is refused signed out, with field errors for bad input, and for a closed venue', async () => {
    const venue = await makeVenue();
    const podId = hex();
    expect((await refusal(() => venueFeedbackService.submit(guest(), input(venue.venueId, podId)))).code).toBe('UNAUTHENTICATED');
    const bad = await refusal(() => venueFeedbackService.submit(member(), input(venue.venueId, podId, { overall: 6 })));
    expect(bad.code).toBe('BAD_USER_INPUT');
    expect(bad.fields).toHaveProperty('overall');
    expect((await refusal(() => venueFeedbackService.submit(member(), input(venue.venueId.toUpperCase(), podId)))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(() => venueFeedbackService.submit(member(), input(hex(), podId)))).code).toBe('NOT_FOUND');
  });

  it('reads back the copy a simultaneous tap saved, and fails plainly when there is none', async () => {
    const venue = await makeVenue();
    const userId = hex();
    const podId = await attendedPod(venue.venueId, userId);
    const raced = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    const upsert = jest.spyOn(VenueFeedbackModel, 'findOneAndUpdate');

    upsert.mockImplementationOnce(() => {
      // The other tap lands first.
      return { lean: async () => Promise.reject(raced) } as never;
    });
    await seedFeedback(venue.venueId, { user_id: new Types.ObjectId(userId), experience_id: new Types.ObjectId(podId), dedupe_key: `${userId}:ATTENDANCE:${podId}`, overall: 5 });
    // The row read before saving is the one the other tap wrote, so this submit is an edit that lost the race.
    const read = await venueFeedbackService.submit(member(userId), input(venue.venueId, podId, { overall: 4 }));
    expect(read.overall).toBe(5);

    await VenueFeedbackModel.deleteMany({});
    upsert.mockImplementationOnce(() => ({ lean: async () => Promise.reject(raced) }) as never);
    expect(await refusal(() => venueFeedbackService.submit(member(userId), input(venue.venueId, podId)))).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Your feedback could not be saved. Try again.',
    });

    upsert.mockImplementationOnce(() => ({ lean: async () => Promise.reject(new Error('disk full')) }) as never);
    await expect(venueFeedbackService.submit(member(userId), input(venue.venueId, podId))).rejects.toThrow('disk full');
  });
});

describe('feedback history', () => {
  it('lists every venue feedback the person gave, newest first, and nobody else’s', async () => {
    const userId = hex();
    const a = await makeVenue('A');
    const b = await makeVenue('B');
    await seedFeedback(a.venueId, { user_id: new Types.ObjectId(userId), created_at: new Date('2026-12-01T00:00:00Z') });
    await seedFeedback(b.venueId, { user_id: new Types.ObjectId(userId), created_at: new Date('2026-12-10T00:00:00Z') });
    await seedFeedback(a.venueId);
    const history = await venueFeedbackService.history(member(userId));
    expect(history.map((row) => row.venue_id)).toEqual([b.venueId, a.venueId]);
    expect((await refusal(() => venueFeedbackService.history(guest()))).code).toBe('UNAUTHENTICATED');
  });

  it('reads a row saved without categories as none', async () => {
    const venue = await makeVenue();
    const userId = hex();
    await seedBareFeedback(venue.venueId, { user_id: new Types.ObjectId(userId) });
    expect((await venueFeedbackService.history(member(userId)))[0].categories).toEqual([]);
  });
});

describe('the Duncit rating', () => {
  it('weighs pod feedback and food-order ratings by count, leaves hidden feedback out, and lists recent words', async () => {
    const venue = await makeVenue();
    await seedFeedback(venue.venueId, { overall: 5, comment: 'Great', tags: ['music'] });
    await seedFeedback(venue.venueId, { overall: 4 });
    await seedFeedback(venue.venueId, { overall: 1, comment: 'Hidden', hidden: true });
    const order = await seedFoodOrder(venue.venueId, '1');
    await VenueFoodOrderModel.collection.updateOne({ _id: order._id }, { $set: { feedback: { rating: 3, comment: '', images: [], submitted_at: new Date() } } });

    const rating = await venueFeedbackService.publicSummary(venue.venueId);

    expect(rating).toMatchObject({ venue_id: venue.venueId, average: 4, count: 3, feedback_count: 2, food_rating_count: 1 });
    expect(rating.distribution).toEqual([
      { stars: 1, count: 0 },
      { stars: 2, count: 0 },
      { stars: 3, count: 0 },
      { stars: 4, count: 1 },
      { stars: 5, count: 1 },
    ]);
    expect(rating.recent).toEqual([{ id: expect.any(String), overall: 5, comment: 'Great', tags: ['music'], created_at: expect.any(String) }]);
  });

  it('is 0 from nobody, never a made-up number, and refused for a closed venue', async () => {
    const venue = await makeVenue();
    expect(await venueFeedbackService.publicSummary(venue.venueId)).toMatchObject({ average: 0, count: 0, recent: [] });
    await VenueModel.updateOne({ _id: venue.venueId }, { is_active: false });
    expect((await refusal(() => venueFeedbackService.publicSummary(venue.venueId))).code).toBe('NOT_FOUND');
  });
});
