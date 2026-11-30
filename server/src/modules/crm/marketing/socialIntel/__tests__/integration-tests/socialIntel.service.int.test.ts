jest.mock('@modules/crm/marketing/igLeads/igLead.discovery', () => ({
  ...jest.requireActual('@modules/crm/marketing/igLeads/igLead.discovery'),
  discoveryContext: jest.fn(),
}));
jest.mock('../../socialIntel.fetch', () => ({ ...jest.requireActual('../../socialIntel.fetch'), fetchProfileWithMedia: jest.fn() }));

import { discoveryContext } from '@modules/crm/marketing/igLeads/igLead.discovery';
import { SocialApiError } from '../../../social/providers/http';
import { fetchProfileWithMedia, type FetchedProfile } from '../../socialIntel.fetch';
import { SocialIntelSnapshotModel, SocialIntelUsageModel } from '../../socialIntel.model';
import { breakerState, intelTiming, lookupProfile, resetIntelBreaker } from '../../socialIntel.service';
import { resetSocialIntelSettingsCache, SocialIntelSettingsModel } from '../../socialIntel.settings';

/**
 * One way to read another account's public profile: reused inside the cache
 * window, one request for callers asking at once, retried only on temporary
 * failures, paused after a rate limit, capped by Duncit's own hourly budget —
 * and a failure never erases the last good read.
 */

const ctx = { igUserId: '17841400', token: 'opened-token', version: 'v23.0', base: 'https://graph.facebook.com', account: { id: 'a1', handle: 'duncit', provider: 'FACEBOOK' as const } };
const fetchMock = fetchProfileWithMedia as jest.Mock;
const contextMock = discoveryContext as jest.Mock;
const HOUR = 3_600_000;

const fetched = (overrides: Partial<FetchedProfile> = {}): FetchedProfile => ({
  profile: { ig_user_id: '1', username: 'lucknowtheatre', name: 'Lucknow Theatre', biography: '', website: '', profile_picture_url: '', followers: 2939, follows: 300, media_count: 593 },
  media: [{ id: 'm1', caption: 'Our play tonight', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/a/', timestamp: '2026-11-27T10:00:00+0000', like_count: 90, comments_count: 5 }],
  fields_unavailable: [],
  partial_error: null,
  ...overrides,
});

const meta = (code: number, subcode?: number) => new SocialApiError('Facebook', 400, 'refused', false, { code, subcode, traceId: 'T1' });
const usage = () => SocialIntelUsageModel.findOne({}).lean<{ requests: number; ok: number; not_readable: number; cache_hits: number; errors: Record<string, number> }>();

beforeAll(() => {
  intelTiming.sleep = jest.fn().mockResolvedValue(undefined);
  intelTiming.jitter = () => 0.5;
});

beforeEach(() => {
  contextMock.mockResolvedValue(ctx);
  fetchMock.mockResolvedValue(fetched());
  resetIntelBreaker();
  resetSocialIntelSettingsCache();
});

describe('reuse', () => {
  it('reads once, then answers from the cache inside the window, counting both', async () => {
    const first = await lookupProfile('@LucknowTheatre');
    expect(first).toMatchObject({ username: 'lucknowtheatre', status: 'OK', from_cache: false, stale: false, via_account: { handle: 'duncit', provider: 'FACEBOOK' } });
    const second = await lookupProfile('https://www.instagram.com/lucknowtheatre/');
    expect(second).toMatchObject({ status: 'OK', from_cache: true, profile: expect.objectContaining({ followers: 2939 }) });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(ctx, 'lucknowtheatre', 25);
    expect(await usage()).toMatchObject({ requests: 1, ok: 1, cache_hits: 1 });
  });

  it('asks again on refresh, and when more posts are wanted than the stored read holds', async () => {
    await lookupProfile('lucknowtheatre');
    await lookupProfile('lucknowtheatre', { refresh: true });
    await lookupProfile('lucknowtheatre', { media_limit: 50 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith(ctx, 'lucknowtheatre', 50);
  });

  it('shares one request between callers asking at the same moment', async () => {
    const [a, b] = await Promise.all([lookupProfile('lucknowtheatre'), lookupProfile('lucknowtheatre')]);
    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('answers from the stored read only when asked for cache only — however old, never calling Meta', async () => {
    expect(await lookupProfile('lucknowtheatre', { cache_only: true })).toMatchObject({ status: 'UNAVAILABLE', diagnostics: [expect.objectContaining({ code: 'INSUFFICIENT_EVIDENCE' })] });
    await lookupProfile('lucknowtheatre');
    await SocialIntelSnapshotModel.updateOne({ username: 'lucknowtheatre' }, { $set: { fresh_until: new Date(Date.now() - HOUR) } });
    expect(await lookupProfile('lucknowtheatre', { cache_only: true })).toMatchObject({ status: 'OK', from_cache: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('profiles Meta does not return', () => {
  it('caches NOT_READABLE with the reason, and never calls it fake', async () => {
    fetchMock.mockResolvedValue(null);
    const first = await lookupProfile('privateperson');
    expect(first).toMatchObject({ status: 'NOT_READABLE', profile: null, diagnostics: [expect.objectContaining({ code: 'UNVERIFIABLE_PROFILE' })] });
    expect(first.diagnostics[0]?.message).toContain('does not mean the profile is fake');
    expect(await lookupProfile('privateperson')).toMatchObject({ status: 'NOT_READABLE', from_cache: true, diagnostics: [expect.objectContaining({ code: 'UNVERIFIABLE_PROFILE' })] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await usage()).toMatchObject({ requests: 1, not_readable: 1 });
  });

  it('reads Meta’s 110/2207013 the same way and keeps its codes', async () => {
    fetchMock.mockRejectedValue(meta(110, 2207013));
    const result = await lookupProfile('maybepersonal');
    expect(result).toMatchObject({ status: 'NOT_READABLE', diagnostics: [expect.objectContaining({ code: 'UNVERIFIABLE_PROFILE', meta_code: 110, meta_subcode: 2207013, trace_id: 'T1' })] });
    expect(await SocialIntelSnapshotModel.findOne({ username: 'maybepersonal' }).lean()).toMatchObject({ status: 'NOT_READABLE' });
  });

  it('never calls Meta for something that is not an Instagram username', async () => {
    expect(await lookupProfile('https://example.com/someone')).toMatchObject({ status: 'NOT_READABLE' });
    expect(contextMock).not.toHaveBeenCalled();
  });
});

describe('failures', () => {
  it('retries a temporary failure twice with backoff, counting every attempt', async () => {
    fetchMock.mockRejectedValueOnce(meta(2)).mockRejectedValueOnce(meta(2)).mockResolvedValueOnce(fetched());
    expect(await lookupProfile('lucknowtheatre')).toMatchObject({ status: 'OK' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(intelTiming.sleep).toHaveBeenCalledTimes(2);
    expect(await usage()).toMatchObject({ requests: 3, ok: 1, errors: { TEMPORARY_ERROR: 2 } });
  });

  it('keeps the last read on a rate limit, marked stale, and pauses further reads', async () => {
    await lookupProfile('lucknowtheatre');
    fetchMock.mockRejectedValue(meta(4));
    const limited = await lookupProfile('lucknowtheatre', { refresh: true });
    expect(limited).toMatchObject({ status: 'UNAVAILABLE', stale: true, profile: expect.objectContaining({ username: 'lucknowtheatre' }), diagnostics: [expect.objectContaining({ code: 'RATE_LIMITED', retryable: true })] });
    expect(breakerState().open).toBe(true);
    const paused = await lookupProfile('natya_lko');
    expect(paused).toMatchObject({ status: 'UNAVAILABLE', profile: null });
    expect(paused.diagnostics[0]?.message).toContain('paused until');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops at Duncit’s own hourly budget without asking Meta', async () => {
    const now = new Date();
    await SocialIntelSettingsModel.create({ key: 'default', hourly_request_budget: 10 });
    await SocialIntelUsageModel.create({ provider: 'INSTAGRAM_BUSINESS_DISCOVERY', hour: new Date(Math.floor(now.getTime() / HOUR) * HOUR), requests: 10 });
    const result = await lookupProfile('lucknowtheatre', { now });
    expect(result).toMatchObject({ status: 'UNAVAILABLE', diagnostics: [expect.objectContaining({ code: 'RATE_LIMITED' })] });
    expect(result.diagnostics[0]?.message).toContain('budget of 10');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says reconnection is needed when no Instagram account can read', async () => {
    contextMock.mockResolvedValue(null);
    expect(await lookupProfile('lucknowtheatre')).toMatchObject({ status: 'UNAVAILABLE', diagnostics: [expect.objectContaining({ code: 'REAUTHORIZATION_REQUIRED' })] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the profile when a later page fails, and says what stopped the read', async () => {
    fetchMock.mockResolvedValue(fetched({ partial_error: meta(4) }));
    expect(await lookupProfile('lucknowtheatre')).toMatchObject({ status: 'OK', diagnostics: [expect.objectContaining({ code: 'RATE_LIMITED' })] });
  });
});
