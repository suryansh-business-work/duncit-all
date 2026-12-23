/** The Google Business Profile calls: the URL and method of each, what is read back, and how a refusal is sorted. */
import { outboundFetch } from '@utils/outboundFetch';
import {
  GoogleBusinessError,
  deleteReply,
  failureKind,
  getReview,
  listLocations,
  listReviews,
  putReply,
  reviewBelongsTo,
  toReview,
} from '../../reputation.googleApi';

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

const fetchMock = outboundFetch as jest.MockedFunction<typeof outboundFetch>;
const answer = (status: number, body: unknown = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const LOCATION = 'accounts/111/locations/222';
const V4 = 'https://mybusiness.googleapis.com/v4';

/** The [url, init] of the nth outbound call. */
const sent = (index = 0) => {
  const [service, url, init] = fetchMock.mock.calls[index];
  expect(service).toBe('Google Business Profile');
  return { url, init: init as RequestInit & { headers: Record<string, string> } };
};

beforeEach(() => fetchMock.mockReset());

/** Google's 429 body; a limit of 0 means the project has no Business Profile API access yet. */
const quotaError = (limit: string) =>
  JSON.stringify({
    error: {
      code: 429,
      status: 'RESOURCE_EXHAUSTED',
      details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'RATE_LIMIT_EXCEEDED', metadata: { quota_limit_value: limit } }],
    },
  });
const ZERO_QUOTA = quotaError('0');

describe('failureKind', () => {
  it.each([
    [401, '', 'AUTH'],
    [400, '{"error":"invalid_grant"}', 'AUTH'],
    [403, '{"error":{"status":"UNAUTHENTICATED"}}', 'AUTH'],
    [404, '', 'NOT_FOUND'],
    [403, 'The caller does not have permission', 'ACCESS'],
    [500, 'backend error', 'FAILED'],
    [429, '', 'FAILED'],
    [429, ZERO_QUOTA, 'ACCESS'],
    [429, quotaError('60'), 'FAILED'],
    [429, '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}', 'FAILED'],
    [429, '{"error":{"details":"not a list"}}', 'FAILED'],
    [429, '{"error":{"details":[null,{"metadata":{}}]}}', 'FAILED'],
    [429, 'Too Many Requests', 'FAILED'],
    [500, ZERO_QUOTA, 'FAILED'],
  ] as const)('%i %s → %s', (status, body, kind) => {
    expect(failureKind(status, body)).toBe(kind);
  });
});

describe('listLocations', () => {
  it('reads every account’s locations with the owner’s token, and maps each one', async () => {
    fetchMock
      .mockResolvedValueOnce(answer(200, { accounts: [{ name: 'accounts/1' }, { name: 'accounts/2' }] }))
      .mockResolvedValueOnce(
        answer(200, {
          locations: [
            {
              name: 'locations/10',
              title: 'Brew Lab',
              metadata: { placeId: 'ChIJplace', hasVoiceOfMerchant: true },
              storefrontAddress: { addressLines: ['12 MG Road', 'Hazratganj'], locality: 'Lucknow' },
            },
            { name: 'locations/11', metadata: { hasVoiceOfMerchant: false }, storefrontAddress: { locality: 'Kanpur' } },
            { name: 'locations/12', storefrontAddress: { addressLines: ['Only a line'] } },
          ],
        })
      )
      // The second account answers with no locations at all.
      .mockResolvedValueOnce(answer(200, {}));

    const locations = await listLocations('tok');

    expect(locations).toEqual([
      { account_name: 'accounts/1', location_name: 'locations/10', title: 'Brew Lab', place_id: 'ChIJplace', verified: true, address: '12 MG Road, Hazratganj, Lucknow' },
      { account_name: 'accounts/1', location_name: 'locations/11', title: '', place_id: '', verified: false, address: 'Kanpur' },
      { account_name: 'accounts/1', location_name: 'locations/12', title: '', place_id: '', verified: false, address: 'Only a line' },
    ]);
    expect(sent(0).url).toBe('https://mybusinessaccountmanagement.googleapis.com/v1/accounts');
    expect(sent(0).init).toMatchObject({ method: 'GET', headers: { authorization: 'Bearer tok' }, body: undefined });
    expect(sent(0).init.headers).not.toHaveProperty('content-type');
    expect(sent(1).url).toBe(
      'https://mybusinessbusinessinformation.googleapis.com/v1/accounts/1/locations?readMask=name%2Ctitle%2Cmetadata%2CstorefrontAddress&pageSize=100'
    );
    expect(sent(2).url).toContain('/v1/accounts/2/locations?');
  });

  it('answers none for a Google account that manages no business, and reads at most 20 accounts', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, {}));
    expect(await listLocations('tok')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(answer(200, { accounts: Array.from({ length: 25 }, (_, i) => ({ name: `accounts/${i}` })) }));
    // A body is read once, so every call gets its own answer.
    fetchMock.mockImplementation(async () => answer(200, { locations: [] }));
    expect(await listLocations('tok')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(21);
  });

  it('turns a refusal into a GoogleBusinessError with Google’s own message, or the status when there is none', async () => {
    fetchMock.mockResolvedValueOnce(answer(403, { error: { message: 'Business Profile API has not been used in project 1' } }));
    await expect(listLocations('tok')).rejects.toEqual(
      expect.objectContaining({ name: 'GoogleBusinessError', kind: 'ACCESS', message: 'Business Profile API has not been used in project 1' })
    );

    fetchMock.mockResolvedValueOnce(answer(500, { error: {} }));
    await expect(listLocations('tok')).rejects.toMatchObject({ kind: 'FAILED', message: 'Google answered 500' });

    fetchMock.mockResolvedValueOnce(answer(502, '<html>Bad gateway</html>'));
    const error = await listLocations('tok').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GoogleBusinessError);
    expect(error).toMatchObject({ kind: 'FAILED', message: 'Google answered 502' });
  });

  it('keeps a long Google message to 500 characters', async () => {
    fetchMock.mockResolvedValueOnce(answer(401, { error: { message: 'x'.repeat(900) } }));
    const error = (await listLocations('tok').catch((caught: unknown) => caught)) as GoogleBusinessError;
    expect(error.kind).toBe('AUTH');
    expect(error.message).toHaveLength(500);
  });
});

describe('reviews', () => {
  it('reads one page newest first, passing the page token on, with Google’s own totals', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(200, {
        reviews: [{ name: `${LOCATION}/reviews/a`, starRating: 'FIVE', comment: 'Great', createTime: 't1', updateTime: 't2', reviewer: { displayName: 'Asha' } }],
        averageRating: 4.6,
        totalReviewCount: 120,
        nextPageToken: 'next',
      })
    );
    const page = await listReviews('tok', LOCATION, 'page-2');
    expect(page).toEqual({
      reviews: [{ name: `${LOCATION}/reviews/a`, reviewer: 'Asha', rating: 5, comment: 'Great', created_at: 't1', updated_at: 't2', reply: '', reply_at: null }],
      average_rating: 4.6,
      total_reviews: 120,
      next_page_token: 'next',
    });
    expect(sent().url).toBe(`${V4}/${LOCATION}/reviews?pageSize=50&orderBy=updateTime+desc&pageToken=page-2`);
  });

  it('says nothing about totals Google did not send, and asks for the first page without a token', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, {}));
    expect(await listReviews('tok', LOCATION)).toEqual({ reviews: [], average_rating: null, total_reviews: null, next_page_token: null });
    expect(sent().url).toBe(`${V4}/${LOCATION}/reviews?pageSize=50&orderBy=updateTime+desc`);
    fetchMock.mockResolvedValueOnce(answer(200, {}));
    await listReviews('tok', LOCATION, null);
    expect(sent(1).url).not.toContain('pageToken');
  });

  it('reads one review by its name', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { name: `${LOCATION}/reviews/a`, starRating: 'TWO', reviewReply: { comment: 'Sorry', updateTime: 't3' } }));
    expect(await getReview('tok', `${LOCATION}/reviews/a`)).toMatchObject({ rating: 2, reply: 'Sorry', reply_at: 't3' });
    expect(sent().url).toBe(`${V4}/${LOCATION}/reviews/a`);
  });

  it('puts a reply as JSON and deletes one, each on the review’s reply resource', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { comment: 'Thank you' }));
    expect(await putReply('tok', `${LOCATION}/reviews/a`, 'Thank you')).toEqual({ comment: 'Thank you' });
    expect(sent(0).url).toBe(`${V4}/${LOCATION}/reviews/a/reply`);
    expect(sent(0).init).toMatchObject({ method: 'PUT', body: JSON.stringify({ comment: 'Thank you' }), headers: { 'content-type': 'application/json' } });

    // Google answers a delete with an empty body.
    fetchMock.mockResolvedValueOnce(answer(200, ''));
    expect(await deleteReply('tok', `${LOCATION}/reviews/a`)).toEqual({});
    expect(sent(1).init).toMatchObject({ method: 'DELETE', body: undefined });
  });

  it('sorts a missing review as NOT_FOUND', async () => {
    fetchMock.mockResolvedValueOnce(answer(404, { error: { message: 'Requested entity was not found.' } }));
    await expect(getReview('tok', `${LOCATION}/reviews/gone`)).rejects.toMatchObject({ kind: 'NOT_FOUND' });
  });
});

describe('toReview', () => {
  it('hides an anonymous reviewer and fills what Google left out', () => {
    expect(toReview({ name: 'r', reviewer: { displayName: 'Hidden', isAnonymous: true }, starRating: 'SIX', createTime: 'c' })).toEqual({
      name: 'r',
      reviewer: '',
      rating: 0,
      comment: '',
      created_at: 'c',
      updated_at: 'c',
      reply: '',
      reply_at: null,
    });
    expect(toReview({ name: 'r', reviewer: {}, reviewReply: {} })).toMatchObject({ reviewer: '', rating: 0, created_at: '', updated_at: '', reply: '', reply_at: null });
    expect(toReview({ name: 'r', starRating: 'THREE', updateTime: 'u' })).toMatchObject({ reviewer: '', rating: 3, updated_at: 'u' });
  });
});

describe('reviewBelongsTo', () => {
  it('lets a venue touch only a well-formed review of its own mapped location', () => {
    expect(reviewBelongsTo(`${LOCATION}/reviews/abc_1-2`, LOCATION)).toBe(true);
    expect(reviewBelongsTo('accounts/111/locations/999/reviews/abc', LOCATION)).toBe(false);
    expect(reviewBelongsTo(`${LOCATION}/reviews/../../locations/999`, LOCATION)).toBe(false);
    expect(reviewBelongsTo(`${LOCATION}/reviews/abc`, '')).toBe(false);
  });
});
