/**
 * Google reviews and the owner's replies: read live, drafted by AI or typed,
 * queued, and sent to Google only when the venue approves one. Google and the
 * AI never answer for real here.
 */
import { refreshAccessToken } from '@modules/platform/mailAutomation/gmail.oauth';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { openaiChat } from '@services/openai/openai.client';
import { outboundFetch } from '@utils/outboundFetch';
import { venueGoogleReviews as reviews } from '../../reputation.reviews';
import { VenueReputationSettingsModel } from '../../venueReputationSettings.model';
import { VenueReviewReplyModel } from '../../venueReviewReply.model';
import {
  LOCATION_PATH,
  REVIEW,
  connectGoogle,
  connectionRow,
  dropVenueName,
  googleAnswer,
  guest,
  hex,
  makeVenue,
  pairDevice,
  rawReview,
  refusal,
  setVenueSmartFlags,
  staff,
  type SmartVenue,
} from '../reputationTestKit';

jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({
  ...jest.requireActual('@modules/platform/mailAutomation/gmail.oauth'),
  refreshAccessToken: jest.fn(),
}));
jest.mock('@utils/outboundFetch', () => ({ ...jest.requireActual('@utils/outboundFetch'), outboundFetch: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

const refresh = refreshAccessToken as jest.Mock;
const fetchMock = outboundFetch as jest.Mock;
const chat = openaiChat as jest.Mock;

const OTHER_REVIEW = 'accounts/111/locations/999/reviews/rev-9';
const aiWrites = (content: string) => chat.mockResolvedValue({ ok: true, content, model: 'gpt-test', usage: {} });

/** Google's review endpoints: one page, one review, and the reply resource. */
function googleHas(answers: { page?: unknown; review?: unknown; replyStatus?: number; onReply?: () => Promise<void> } = {}) {
  fetchMock.mockImplementation(async (_service: string, url: string) => {
    if (url.endsWith('/reply')) {
      await answers.onReply?.();
      const status = answers.replyStatus ?? 200;
      return googleAnswer(status, status === 200 ? {} : { error: { message: 'Backend error' } });
    }
    if (url.includes('/reviews?')) return googleAnswer(200, answers.page ?? {});
    if (url.includes('/reviews/')) return googleAnswer(200, answers.review ?? rawReview('rev-1'));
    throw new Error(`Unexpected Google call ${url}`);
  });
}

const pendingReply = (venueId: string, over: Record<string, unknown> = {}) =>
  VenueReviewReplyModel.create({ venue_id: venueId, review_name: REVIEW, text: 'Thank you for visiting us!', language: 'en', created_by: 'Owner', ...over });

async function connectedVenue(name?: string): Promise<SmartVenue> {
  const venue = await makeVenue(name);
  await connectGoogle(venue.venueId);
  return venue;
}

beforeEach(async () => {
  await setVenueSmartFlags(true);
  refresh.mockReset().mockResolvedValue({ access_token: 'access-1', expires_in: 3600, scope: '' });
  fetchMock.mockReset();
  chat.mockReset();
});

describe('the review list', () => {
  it('needs a chosen Google location', async () => {
    const venue = await makeVenue();
    const refused = { code: 'FAILED_PRECONDITION', message: 'Choose your Google location first' };
    expect(await refusal(() => reviews.list(venue.owner, venue.venueId, {}, null))).toMatchObject(refused);
    await connectGoogle(venue.venueId, { location_name: '' });
    expect(await refusal(() => reviews.list(venue.owner, venue.venueId, {}, null))).toMatchObject(refused);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows Google’s page live, marks reviews with a reply waiting, keeps Google’s rating, and filters', async () => {
    const venue = await connectedVenue();
    const rev3 = `${LOCATION_PATH}/reviews/rev-3`;
    await pendingReply(venue.venueId, { review_name: rev3 });
    await pendingReply(venue.venueId, { status: 'PUBLISHED' });
    googleHas({
      page: {
        reviews: [rawReview('rev-1'), rawReview('rev-2', { starRating: 'FIVE', reviewReply: { comment: 'Thanks!', updateTime: '2026-12-03T00:00:00Z' } }), rawReview('rev-3', { starRating: 'ONE' })],
        averageRating: 4.3,
        totalReviewCount: 57,
        nextPageToken: 'next-2',
      },
    });

    const all = await reviews.list(venue.owner, venue.venueId, { page_token: 'next-1' }, null);
    expect(all.reviews.map((review) => [review.name.split('/').pop(), review.rating, review.reply_pending])).toEqual([
      ['rev-1', 4, false],
      ['rev-2', 5, false],
      ['rev-3', 1, true],
    ]);
    expect(all).toMatchObject({ average_rating: 4.3, total_reviews: 57, next_page_token: 'next-2' });
    expect(fetchMock.mock.calls[0][1]).toContain(`/${LOCATION_PATH}/reviews?`);
    expect(fetchMock.mock.calls[0][1]).toContain('pageToken=next-1');
    expect(await connectionRow(venue.venueId)).toMatchObject({ google_rating: 4.3, google_review_count: 57, metrics_at: expect.any(Date) });

    const names = async (args: Parameters<typeof reviews.list>[2]) => (await reviews.list(venue.owner, venue.venueId, args, null)).reviews.map((review) => review.name.split('/').pop());
    expect(await names({ unanswered_only: true })).toEqual(['rev-1', 'rev-3']);
    expect(await names({ rating: 5 })).toEqual(['rev-2']);
    expect(await names({ unanswered_only: false, rating: null })).toEqual(['rev-1', 'rev-2', 'rev-3']);
  });

  it('reads an empty page without touching Google’s saved rating', async () => {
    const venue = await connectedVenue();
    googleHas({ page: {} });
    expect(await reviews.list(venue.owner, venue.venueId, {}, null)).toEqual({ reviews: [], average_rating: null, total_reviews: null, next_page_token: null });
    expect((await connectionRow(venue.venueId))?.metrics_at).toBeNull();
  });
});

describe('one review', () => {
  it('is read live from Google, and only from the venue’s own location', async () => {
    const venue = await connectedVenue();
    googleHas();
    expect(await reviews.get(venue.owner, venue.venueId, ` ${REVIEW} `, null)).toMatchObject({ name: REVIEW, reviewer: 'Asha', rating: 4 });
    expect(await refusal(() => reviews.get(venue.owner, venue.venueId, OTHER_REVIEW, null))).toMatchObject({
      code: 'FORBIDDEN',
      message: 'That review is not on your Google location',
    });
    expect(await refusal(() => reviews.get(venue.owner, venue.venueId, 42, null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a review' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('an AI reply draft', () => {
  it('is written in the venue’s chosen style and voice and goes to the approval queue, never to Google', async () => {
    const venue = await connectedVenue('Brew Lab');
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, brand_voice: 'warm and witty', reply_style: 'PROFESSIONAL' });
    googleHas();
    aiWrites('  Thank you, Asha! We are glad you enjoyed the coffee.  ');

    const draft = await reviews.draft(venue.owner, venue.venueId, REVIEW, null, null);

    expect(draft).toMatchObject({ review_name: REVIEW, text: 'Thank you, Asha! We are glad you enjoyed the coffee.', language: 'en', ai_drafted: true, status: 'PENDING_APPROVAL', created_by: 'Owner', decided_by: '', decided_at: null, publish_error: '' });
    const [request] = chat.mock.calls[0];
    expect(request).toMatchObject({ task: 'venue_reputation.reply', user_id: venue.ownerId });
    expect(request.messages[0].content).toContain('Reply to a 4-star review of "Brew Lab" in English. Tone: professional and warm. The venue describes its voice as: warm and witty.');
    expect(request.messages[1].content).toBe('<review>\nLovely coffee and friendly staff\n</review>');
    expect(fetchMock.mock.calls.every(([, url]) => !String(url).endsWith('/reply'))).toBe(true);
  });

  it('takes the style asked for, replaces the earlier draft, and works for a venue saved without a name', async () => {
    const venue = await connectedVenue();
    await dropVenueName(venue.venueId);
    googleHas();
    aiWrites('First draft.');
    await reviews.draft(venue.owner, venue.venueId, REVIEW, null, null);
    aiWrites('Thanks a lot!');
    const second = await reviews.draft(venue.owner, venue.venueId, REVIEW, 'CONCISE', null);

    expect(second.text).toBe('Thanks a lot!');
    expect(chat.mock.calls[1][0].messages[0].content).toContain('review of "" in English. Tone: short: two sentences at most.');
    expect(await VenueReviewReplyModel.countDocuments({ venue_id: venue.venueId })).toBe(1);
  });

  it('is refused, with nothing saved, for an unknown style, a draft that breaks the reply rules, or AI switched off', async () => {
    const venue = await connectedVenue();
    googleHas();
    expect(await refusal(() => reviews.draft(venue.owner, venue.venueId, REVIEW, 'LOUD', null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a reply style' });

    aiWrites('Sorry! Here is a discount voucher for your next visit.');
    expect(await refusal(() => reviews.draft(venue.owner, venue.venueId, REVIEW, null, null))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'A reply cannot contain a promise of money or free items',
    });

    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, ai_enabled: false });
    expect(await refusal(() => reviews.draft(venue.owner, venue.venueId, REVIEW, null, null))).toMatchObject({
      code: 'FEATURE_DISABLED',
      message: 'AI help is switched off for this venue. Turn it on in Reputation settings.',
    });
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPUTATION_AI]);
    expect((await refusal(() => reviews.draft(venue.owner, venue.venueId, REVIEW, null, null))).code).toBe('FEATURE_DISABLED');

    expect(chat).toHaveBeenCalledTimes(1);
    expect(await VenueReviewReplyModel.countDocuments({})).toBe(0);
  });
});

describe('a reply typed by hand', () => {
  it('is saved by whoever typed it, in the language it was written in', async () => {
    const venue = await connectedVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Front desk');
    const saved = await reviews.saveManual(guest(), venue.venueId, REVIEW, '  Bahut shukriya, aap phir aaiye!  ', manager.session);
    expect(saved).toMatchObject({ text: 'Bahut shukriya, aap phir aaiye!', language: 'hinglish', ai_drafted: false, created_by: 'Front desk' });
  });

  it('keeps an edited AI draft marked as AI-drafted', async () => {
    const venue = await connectedVenue();
    googleHas();
    aiWrites('Thank you for the lovely words.');
    await reviews.draft(venue.owner, venue.venueId, REVIEW, null, null);
    const edited = await reviews.saveManual(venue.owner, venue.venueId, REVIEW, 'Thank you, Asha, see you soon.', null);
    expect(edited).toMatchObject({ text: 'Thank you, Asha, see you soon.', ai_drafted: true });
    expect(await VenueReviewReplyModel.countDocuments({ venue_id: venue.venueId })).toBe(1);
  });

  it.each([
    [' a ', 'Write a reply'],
    ['x'.repeat(4001), 'Keep the reply under 4000 characters'],
    ['Call us on 98765 43210 to sort this out', 'A reply cannot contain personal details'],
    ['Please change your review and we will refund you', 'A reply cannot contain a promise of money or free items, a request to change the review'],
  ])('refuses %j', async (text, message) => {
    const venue = await connectedVenue();
    expect(await refusal(() => reviews.saveManual(venue.owner, venue.venueId, REVIEW, text, null))).toMatchObject({ code: 'BAD_USER_INPUT', message });
    expect(await VenueReviewReplyModel.countDocuments({})).toBe(0);
  });

  it('is refused for a review that is not the venue’s', async () => {
    const venue = await connectedVenue();
    expect((await refusal(() => reviews.saveManual(venue.owner, venue.venueId, OTHER_REVIEW, 'Thank you!', null))).code).toBe('FORBIDDEN');
  });
});

describe('saving a reply when two saves meet', () => {
  const raced = () => Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

  it('updates the reply the other save created, fails plainly when there is none, and passes on any other failure', async () => {
    const venue = await makeVenue();
    const upsert = jest.spyOn(VenueReviewReplyModel, 'findOneAndUpdate');

    await pendingReply(venue.venueId, { text: 'The other save' });
    upsert.mockImplementationOnce(() => ({ lean: async () => Promise.reject(raced()) }) as never);
    expect(await reviews.save(venue.venueId, REVIEW, 'This save', 'en', false, 'Owner')).toMatchObject({ text: 'This save' });
    expect(await VenueReviewReplyModel.countDocuments({})).toBe(1);

    await VenueReviewReplyModel.deleteMany({});
    upsert.mockImplementationOnce(() => ({ lean: async () => Promise.reject(raced()) }) as never);
    expect(await refusal(() => reviews.save(venue.venueId, REVIEW, 'Lost', 'en', false, 'Owner'))).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'The reply could not be saved. Try again.',
    });

    upsert.mockImplementationOnce(() => ({ lean: async () => Promise.reject(new Error('disk full')) }) as never);
    await expect(reviews.save(venue.venueId, REVIEW, 'Broken', 'en', false, 'Owner')).rejects.toThrow('disk full');
    upsert.mockRestore();
  });
});

describe('the reply queue', () => {
  it('lists the venue’s replies by status, waiting ones unless another status is asked for', async () => {
    const venue = await makeVenue();
    const seed = async (id: string, minutesAgo: number, status = 'PENDING_APPROVAL') => {
      const row = await pendingReply(venue.venueId, { review_name: `${LOCATION_PATH}/reviews/${id}`, status });
      await VenueReviewReplyModel.collection.updateOne({ _id: row._id }, { $set: { updated_at: new Date(Date.now() - minutesAgo * 60_000) } });
    };
    await seed('a', 10);
    await seed('b', 5);
    await seed('c', 1, 'PUBLISHED');
    await seed('d', 1, 'REJECTED');
    await pendingReply((await makeVenue('Other')).venueId);
    const queue = async (status: unknown) => (await reviews.queue(venue.owner, venue.venueId, status, null)).map((row) => row.review_name.split('/').pop());

    expect(await queue(null)).toEqual(['b', 'a']);
    expect(await queue('PUBLISHED')).toEqual(['c']);
    expect(await queue('REJECTED')).toEqual(['d']);
    expect(await queue('EVERYTHING')).toEqual(['b', 'a']);
  });
});

describe('approving a reply', () => {
  it('sends that one reply to Google and records who approved it', async () => {
    const venue = await connectedVenue();
    const reply = await pendingReply(venue.venueId, { ai_drafted: true });
    googleHas();

    const published = await reviews.approve(venue.owner, venue.venueId, reply._id.toHexString(), null);

    expect(published).toMatchObject({ status: 'PUBLISHED', decided_by: 'Owner', decided_at: expect.any(String), publish_error: '', ai_drafted: true });
    const [, url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://mybusiness.googleapis.com/v4/${REVIEW}/reply`);
    expect(init).toMatchObject({ method: 'PUT', body: JSON.stringify({ comment: 'Thank you for visiting us!' }) });
  });

  it('may be done from a manager device, never by Duncit staff', async () => {
    const venue = await connectedVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Front desk');
    const reply = await pendingReply(venue.venueId);
    googleHas();
    expect(await refusal(() => reviews.approve(staff(), venue.venueId, reply._id.toHexString(), null))).toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the venue can reply on its Google profile',
    });
    expect((await reviews.approve(guest(), venue.venueId, reply._id.toHexString(), manager.session)).decided_by).toBe('Front desk');
  });

  it('is refused for a bad id, an upper-case id, or a reply no longer waiting', async () => {
    const venue = await connectedVenue();
    const published = await pendingReply(venue.venueId, { status: 'PUBLISHED' });
    const refusedId = { code: 'BAD_USER_INPUT', message: 'Choose a reply' };
    expect(await refusal(() => reviews.approve(venue.owner, venue.venueId, 'nope', null))).toMatchObject(refusedId);
    expect(await refusal(() => reviews.approve(venue.owner, venue.venueId, hex().toUpperCase(), null))).toMatchObject(refusedId);
    const gone = { code: 'NOT_FOUND', message: 'That reply is no longer waiting for approval' };
    expect(await refusal(() => reviews.approve(venue.owner, venue.venueId, published._id.toHexString(), null))).toMatchObject(gone);
    expect(await refusal(() => reviews.approve(venue.owner, venue.venueId, hex(), null))).toMatchObject(gone);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('checks the reply rules and the review’s location again before sending', async () => {
    const venue = await connectedVenue();
    const unsafe = await pendingReply(venue.venueId, { text: 'Write to owner@cafe.test for a refund' });
    const foreign = await pendingReply(venue.venueId, { review_name: OTHER_REVIEW });
    expect(await refusal(() => reviews.approve(venue.owner, venue.venueId, unsafe._id.toHexString(), null))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'A reply cannot contain personal details, a promise of money or free items',
    });
    expect((await refusal(() => reviews.approve(venue.owner, venue.venueId, foreign._id.toHexString(), null))).code).toBe('FORBIDDEN');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the reply waiting with Google’s reason when Google refuses it', async () => {
    const venue = await connectedVenue();
    const reply = await pendingReply(venue.venueId);
    googleHas({ replyStatus: 500 });
    expect(await refusal(() => reviews.approve(venue.owner, venue.venueId, reply._id.toHexString(), null))).toMatchObject({
      code: 'GOOGLE_UNAVAILABLE',
      message: 'Google could not be reached: Backend error',
    });
    expect(await VenueReviewReplyModel.findById(reply._id).lean()).toMatchObject({ status: 'PENDING_APPROVAL', publish_error: 'Google could not be reached: Backend error' });
  });

  it('records a plain "Failed" when the send breaks with something that is not an error', async () => {
    const venue = await connectedVenue();
    const reply = await pendingReply(venue.venueId);
    fetchMock.mockRejectedValue('socket closed');
    await expect(reviews.approve(venue.owner, venue.venueId, reply._id.toHexString(), null)).rejects.toBe('socket closed');
    expect((await VenueReviewReplyModel.findById(reply._id).lean())?.publish_error).toBe('Failed');
  });

  it('answers the reply as it was read when someone else decided it while Google was answering', async () => {
    const venue = await connectedVenue();
    const reply = await pendingReply(venue.venueId);
    googleHas({ onReply: async () => void (await VenueReviewReplyModel.updateOne({ _id: reply._id }, { $set: { status: 'REJECTED' } })) });
    const answered = await reviews.approve(venue.owner, venue.venueId, reply._id.toHexString(), null);
    expect(answered).toMatchObject({ id: reply._id.toHexString(), status: 'PENDING_APPROVAL' });
    expect((await VenueReviewReplyModel.findById(reply._id).lean())?.status).toBe('REJECTED');
  });
});

describe('rejecting a reply', () => {
  it('takes it out of the queue with who decided, and only while it is waiting', async () => {
    const venue = await makeVenue();
    const reply = await pendingReply(venue.venueId);
    expect(await reviews.reject(venue.owner, venue.venueId, reply._id.toHexString(), null)).toMatchObject({ status: 'REJECTED', decided_by: 'Owner', decided_at: expect.any(String) });
    expect(await refusal(() => reviews.reject(venue.owner, venue.venueId, reply._id.toHexString(), null))).toMatchObject({
      code: 'NOT_FOUND',
      message: 'That reply is no longer waiting for approval',
    });
    expect((await refusal(() => reviews.reject(venue.owner, venue.venueId, 'nope', null))).code).toBe('BAD_USER_INPUT');
  });
});

describe('taking a reply off Google', () => {
  it('deletes the venue’s reply on its own review, by the venue only', async () => {
    const venue = await connectedVenue();
    googleHas();
    expect(await reviews.deleteReply(venue.owner, venue.venueId, REVIEW, null)).toBe(true);
    const [, url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://mybusiness.googleapis.com/v4/${REVIEW}/reply`);
    expect(init).toMatchObject({ method: 'DELETE', body: undefined });

    expect((await refusal(() => reviews.deleteReply(staff(), venue.venueId, REVIEW, null))).code).toBe('FORBIDDEN');
    expect((await refusal(() => reviews.deleteReply(venue.owner, venue.venueId, OTHER_REVIEW, null))).code).toBe('FORBIDDEN');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
