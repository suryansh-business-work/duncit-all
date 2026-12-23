/**
 * Duncit feedback as the venue sees it, complaints and the AI helps on them,
 * against the in-memory database.
 */
import mongoose, { Types } from 'mongoose';
import { openaiChat } from '@services/openai/openai.client';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { venueReputationService as service } from '../../reputation.service';
import { VenueFeedbackModel } from '../../venueFeedback.model';
import { VenueReputationSettingsModel } from '../../venueReputationSettings.model';
import { dropVenueName, guest, hex, makeVenue, pairDevice, refusal, seedBareFeedback, seedFeedback, setVenueSmartFlags } from '../reputationTestKit';

jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

const chat = openaiChat as jest.Mock;
const answers = (content: string) => chat.mockResolvedValue({ ok: true, content, model: 'gpt-test', usage: {} });

beforeEach(async () => {
  await setVenueSmartFlags(true);
  chat.mockReset();
});

describe('the feedback list', () => {
  it('shows each feedback newest first, with the guest’s first name and never anything else about them', async () => {
    const venue = await makeVenue();
    const userId = new Types.ObjectId();
    await mongoose.connection.collection('users').insertOne({ _id: userId, profile: { first_name: 'Asha', last_name: 'Rao' }, phone: '9876543210' });
    await seedFeedback(venue.venueId, { user_id: userId, overall: 5, categories: { SERVICE: 5 }, comment: 'Lovely', tags: ['music'], follow_up_consent: true, created_at: new Date('2026-12-10T00:00:00Z') });
    await seedFeedback(venue.venueId, { overall: 2, created_at: new Date('2026-12-01T00:00:00Z'), complaint: { status: 'OPEN' } });
    await seedFeedback(venue.venueId, { overall: 1, hidden: true });
    await seedFeedback((await makeVenue('Other')).venueId, { overall: 1 });

    const page = await service.feedbackList(venue.owner, venue.venueId, {}, null);

    expect(page).toMatchObject({ total: 2, page: 1, page_size: 20 });
    expect(page.items[0]).toEqual({
      id: expect.any(String),
      overall: 5,
      categories: [{ category: 'SERVICE', rating: 5 }],
      comment: 'Lovely',
      tags: ['music'],
      follow_up_consent: true,
      customer_name: 'Asha',
      created_at: '2026-12-10T00:00:00.000Z',
      complaint: null,
    });
    expect(page.items[1]).toMatchObject({ customer_name: '', complaint: { status: 'OPEN', assignee: '', notes: [], resolved_at: null } });
    expect(JSON.stringify(page)).not.toContain('9876543210');
  });

  it('filters by stars and complaint status, ignoring a filter outside the scale, and pages 20 at a time', async () => {
    const venue = await makeVenue();
    for (let i = 0; i < 22; i += 1) await seedFeedback(venue.venueId, { overall: 4 });
    await seedFeedback(venue.venueId, { overall: 1, complaint: { status: 'RESOLVED' } });
    const list = (args: Parameters<typeof service.feedbackList>[2]) => service.feedbackList(venue.owner, venue.venueId, args, null);

    expect((await list({ rating: 1 })).total).toBe(1);
    expect((await list({ rating: 9 })).total).toBe(23);
    expect((await list({ complaint: 'RESOLVED' })).items.map((item) => item.overall)).toEqual([1]);
    expect((await list({ complaint: 'LOST' })).total).toBe(23);
    expect((await list({ page: 2 })).items).toHaveLength(3);
    expect((await list({ page: 0, rating: null, complaint: null })).page).toBe(1);
    expect((await list({ page: 9999 })).page).toBe(500);
  });

  it('reads an older row saved without categories or complaint details', async () => {
    const venue = await makeVenue();
    await seedBareFeedback(venue.venueId, { complaint: {} });
    const [item] = (await service.feedbackList(venue.owner, venue.venueId, {}, null)).items;
    expect(item).toMatchObject({ categories: [], complaint: { status: 'OPEN', assignee: '', notes: [], resolved_at: null } });
  });
});

describe('a complaint', () => {
  it('moves through its statuses, is assigned, collects notes by who wrote them, and dates its resolution once', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Front desk');
    const feedback = await seedFeedback(venue.venueId, { overall: 1, complaint: { status: 'OPEN' } });
    const id = feedback._id.toHexString();

    const started = await service.updateComplaint(venue.owner, venue.venueId, id, { status: 'IN_PROGRESS', assignee: ' Ravi ', note: ' Called the guest ' }, null);
    expect(started.complaint).toMatchObject({ status: 'IN_PROGRESS', assignee: 'Ravi', resolved_at: null });
    expect(started.complaint?.notes).toEqual([{ text: 'Called the guest', by: 'Owner', at: expect.any(String) }]);

    const resolved = await service.updateComplaint(guest(), venue.venueId, id, { status: 'RESOLVED', note: 'Refunded at the counter' }, manager.session);
    expect(resolved.complaint).toMatchObject({ status: 'RESOLVED', assignee: 'Ravi' });
    expect(resolved.complaint?.notes.map((note) => note.by)).toEqual(['Owner', 'Front desk']);
    const resolvedAt = resolved.complaint?.resolved_at;
    expect(resolvedAt).toEqual(expect.any(String));

    // A note on a resolved complaint keeps its date; reopening clears it.
    const noted = await service.updateComplaint(venue.owner, venue.venueId, id, { note: 'Guest thanked us' }, null);
    expect(noted.complaint).toMatchObject({ status: 'RESOLVED', resolved_at: resolvedAt });
    expect((await service.updateComplaint(venue.owner, venue.venueId, id, { status: 'OPEN' }, null)).complaint?.resolved_at).toBeNull();
  });

  it('turns feedback without one into a complaint when staff act on it', async () => {
    const venue = await makeVenue();
    const feedback = await seedFeedback(venue.venueId, { overall: 3 });
    const updated = await service.updateComplaint(venue.owner, venue.venueId, feedback._id.toHexString(), null, null);
    expect(updated.complaint).toEqual({ status: 'OPEN', assignee: '', notes: [], resolved_at: null });
  });

  it('keeps the last 100 notes', async () => {
    const venue = await makeVenue();
    const notes = Array.from({ length: 100 }, (_, i) => ({ text: `n${i}`, by: 'Owner', at: new Date() }));
    const feedback = await seedFeedback(venue.venueId, { overall: 1, complaint: { status: 'OPEN', notes } });
    const updated = await service.updateComplaint(venue.owner, venue.venueId, feedback._id.toHexString(), { note: 'latest' }, null);
    expect(updated.complaint?.notes).toHaveLength(100);
    expect(updated.complaint?.notes[0].text).toBe('n1');
    expect(updated.complaint?.notes.at(-1)?.text).toBe('latest');
  });

  it('answers what was read when the row disappears while it is saved', async () => {
    const venue = await makeVenue();
    const feedback = await seedFeedback(venue.venueId, { overall: 1, comment: 'Gone soon' });
    const save = jest.spyOn(VenueFeedbackModel, 'findOneAndUpdate').mockReturnValueOnce({ lean: async () => null } as never);
    expect(await service.updateComplaint(venue.owner, venue.venueId, feedback._id.toHexString(), { status: 'RESOLVED' }, null)).toMatchObject({
      comment: 'Gone soon',
      complaint: null,
    });
    save.mockRestore();
  });

  it.each([
    [{ status: 'CLOSED' }, 'Choose a status'],
    [{ assignee: 'x'.repeat(81) }, 'Keep the name under 80 characters'],
    [{ note: 'x'.repeat(1001) }, 'Keep the note under 1000 characters'],
  ])('refuses %j', async (input, message) => {
    const venue = await makeVenue();
    const feedback = await seedFeedback(venue.venueId, { overall: 1 });
    expect(await refusal(() => service.updateComplaint(venue.owner, venue.venueId, feedback._id.toHexString(), input, null))).toMatchObject({ code: 'BAD_USER_INPUT', message });
  });

  it('is refused for feedback of another venue, an unknown one, or a bad id', async () => {
    const venue = await makeVenue();
    const theirs = await seedFeedback((await makeVenue('Other')).venueId, { overall: 1 });
    expect(await refusal(() => service.updateComplaint(venue.owner, venue.venueId, theirs._id.toHexString(), {}, null))).toMatchObject({ code: 'NOT_FOUND', message: 'Feedback not found' });
    expect((await refusal(() => service.updateComplaint(venue.owner, venue.venueId, hex(), {}, null))).code).toBe('NOT_FOUND');
    expect(await refusal(() => service.updateComplaint(venue.owner, venue.venueId, 'nope', {}, null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a feedback' });
  });
});

describe('AI next steps for a complaint', () => {
  it('asks with the venue’s name, the rating, the words and the category ratings', async () => {
    const venue = await makeVenue('Brew Lab');
    const feedback = await seedFeedback(venue.venueId, { overall: 2, comment: 'Cold food', categories: { FOOD_BEVERAGE: 1, SERVICE: 3 } });
    answers('1. Reheat policy');
    expect(await service.suggestResolution(venue.owner, venue.venueId, feedback._id.toHexString(), null)).toBe('1. Reheat policy');
    const [request] = chat.mock.calls[0];
    expect(request).toMatchObject({ task: 'venue_reputation.resolution', user_id: venue.ownerId });
    expect(request.messages[0].content).toContain('the staff of "Brew Lab" handle a 2-star complaint');
    expect(request.messages[1].content).toContain('Cold food\nCategory ratings: FOOD_BEVERAGE 1/5, SERVICE 3/5');
  });

  it('works on an older row without categories, at a venue saved without a name', async () => {
    const venue = await makeVenue();
    await dropVenueName(venue.venueId);
    const id = await seedBareFeedback(venue.venueId, { comment: 'Late' });
    answers('Call back');
    await service.suggestResolution(venue.owner, venue.venueId, id, null);
    const [request] = chat.mock.calls[0];
    expect(request.messages[0].content).toContain('the staff of "" handle');
    expect(request.messages[1].content).toContain('Late\nCategory ratings: \n');
  });

  it('is refused with the AI off, for the venue or the platform, and for unknown feedback', async () => {
    const venue = await makeVenue();
    const feedback = await seedFeedback(venue.venueId, { overall: 1 });
    expect((await refusal(() => service.suggestResolution(venue.owner, venue.venueId, hex(), null))).code).toBe('NOT_FOUND');
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, ai_enabled: false });
    expect((await refusal(() => service.suggestResolution(venue.owner, venue.venueId, feedback._id.toHexString(), null))).code).toBe('FEATURE_DISABLED');
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPUTATION_AI]);
    expect((await refusal(() => service.suggestImprovements(venue.owner, venue.venueId, null))).code).toBe('FEATURE_DISABLED');
    expect(chat).not.toHaveBeenCalled();
  });
});

describe('AI improvement ideas', () => {
  it('learns from the last 90 days of visible feedback, saves the answer, and answers the same feedback from it', async () => {
    const venue = await makeVenue('Brew Lab');
    await seedFeedback(venue.venueId, { overall: 2, tags: ['slow', 'cold'], categories: { SERVICE: 2 }, comment: 'Waited long' });
    await seedFeedback(venue.venueId, { overall: 1, hidden: true, comment: 'Hidden' });
    await seedFeedback(venue.venueId, { overall: 1, comment: 'Ancient', created_at: new Date(Date.now() - 100 * 86_400_000) });
    answers('Serve faster');

    const first = await service.suggestImprovements(venue.owner, venue.venueId, null);
    expect(first).toMatchObject({ text: 'Serve faster', cached: false });
    const user = chat.mock.calls[0][0].messages[1].content as string;
    expect(user).toContain('2/5 slow,cold SERVICE:2 Waited long');
    expect(user).not.toMatch(/Hidden|Ancient/);
    expect(chat.mock.calls[0][0].messages[0].content).toContain('the owner of "Brew Lab"');

    const again = await service.suggestImprovements(venue.owner, venue.venueId, null);
    expect(again).toEqual({ text: 'Serve faster', at: first.at, cached: true });
    expect(chat).toHaveBeenCalledTimes(1);

    // New feedback means a new answer.
    await seedFeedback(venue.venueId, { overall: 5, comment: 'Better now' });
    answers('Keep it up');
    expect(await service.suggestImprovements(venue.owner, venue.venueId, null)).toMatchObject({ text: 'Keep it up', cached: false });
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it('reads older rows without categories, at a venue saved without a name', async () => {
    const venue = await makeVenue();
    await dropVenueName(venue.venueId);
    await seedBareFeedback(venue.venueId, { comment: 'Late' });
    answers('Be on time');
    await service.suggestImprovements(venue.owner, venue.venueId, null);
    expect(chat.mock.calls[0][0].messages[1].content).toContain('2/5   Late');
    expect(chat.mock.calls[0][0].messages[0].content).toContain('the owner of ""');
  });

  it('says there is nothing to learn from yet instead of calling AI', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => service.suggestImprovements(venue.owner, venue.venueId, null))).toMatchObject({
      code: 'FAILED_PRECONDITION',
      message: 'There is no Duncit feedback in the last 90 days to learn from yet',
    });
    expect(chat).not.toHaveBeenCalled();
  });
});
