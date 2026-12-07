import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setProductDomains } from '@duncit/utils';
import { currentSiteUrl, keepSiteUrlFresh, SITE_URL_REFRESH_MS } from './site-url';

const answer = (mainSiteUrl: string) => ({
  ok: true,
  status: 200,
  json: async () => ({ data: { publicDomains: { main_site_url: mainSiteUrl } } }),
});

beforeEach(() => setProductDomains({}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('currentSiteUrl', () => {
  it('prefers the Tech portal answer', () => {
    setProductDomains({ main_site_url: 'https://example.com/' });

    expect(currentSiteUrl({ SITE_URL: 'https://image.duncit.com' })).toBe('https://example.com');
  });

  it('falls back to the image SITE_URL, without a trailing slash', () => {
    expect(currentSiteUrl({ SITE_URL: 'https://image.duncit.com/' })).toBe('https://image.duncit.com');
  });

  it('falls back to the staging twin on a staging server, else production', () => {
    expect(currentSiteUrl({ GRAPHQL_URL: 'https://staging.server.duncit.com/graphql' })).toBe('https://staging.duncit.com');
    expect(currentSiteUrl({ GRAPHQL_URL: 'https://server.duncit.com/graphql' })).toBe('https://duncit.com');
    expect(currentSiteUrl({})).toBe('https://duncit.com');
  });

  it('reads the process environment by default', () => {
    vi.stubEnv('SITE_URL', 'https://process.duncit.com');
    expect(currentSiteUrl()).toBe('https://process.duncit.com');
    vi.unstubAllEnvs();
  });
});

describe('keepSiteUrlFresh', () => {
  it('does nothing without a GraphQL endpoint', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const stop = keepSiteUrlFresh({});
    stop();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks at start and on every interval, keeping the last good answer when a refresh fails', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(answer('https://first.example.com'))
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(answer('https://third.example.com'));
    vi.stubGlobal('fetch', fetchMock);
    const env = { GRAPHQL_URL: 'https://server.duncit.com/graphql' };

    const stop = keepSiteUrlFresh(env, 1000);
    await vi.waitFor(() => expect(currentSiteUrl(env)).toBe('https://first.example.com'));

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(currentSiteUrl(env)).toBe('https://first.example.com');

    await vi.advanceTimersByTimeAsync(1000);
    expect(currentSiteUrl(env)).toBe('https://third.example.com');

    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenCalledWith('https://server.duncit.com/graphql', expect.objectContaining({ method: 'POST' }));
  });

  it('refreshes every five minutes by default, from the process environment', async () => {
    vi.useFakeTimers();
    vi.stubEnv('GRAPHQL_URL', 'https://server.duncit.com/graphql');
    const fetchMock = vi.fn().mockResolvedValue(answer('https://duncit.com'));
    vi.stubGlobal('fetch', fetchMock);

    const stop = keepSiteUrlFresh();
    await vi.advanceTimersByTimeAsync(SITE_URL_REFRESH_MS);
    stop();
    vi.unstubAllEnvs();

    expect(SITE_URL_REFRESH_MS).toBe(300_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
