import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BRAND_SOCIAL_HOSTS,
  BRAND_SOCIAL_LIMITS,
  BRAND_SOCIAL_LINKS_QUERY,
  BRAND_SOCIAL_LINKS_TIMEOUT_MS,
  BRAND_SOCIAL_PLATFORMS,
  brandSocialUrlIssue,
  fetchBrandSocialLinks,
  isBrandSocialHost,
  isBrandSocialPlatform,
  visibleBrandSocialLinks,
} from '../src/brand-social-links';

const GRAPHQL = 'https://staging.server.duncit.com/graphql';
const answer = (body: unknown, init: { ok?: boolean; status?: number } = {}) =>
  vi.fn().mockResolvedValue({ ok: init.ok ?? true, status: init.status ?? 200, json: async () => body });

afterEach(() => vi.restoreAllMocks());

describe('the platform list', () => {
  it('names every major network once, with at least one site each', () => {
    expect(BRAND_SOCIAL_PLATFORMS).toEqual(['FACEBOOK', 'INSTAGRAM', 'YOUTUBE', 'THREADS', 'X', 'SNAPCHAT', 'LINKEDIN', 'WHATSAPP', 'TELEGRAM', 'PINTEREST']);
    expect(new Set(BRAND_SOCIAL_PLATFORMS).size).toBe(BRAND_SOCIAL_PLATFORMS.length);
    for (const platform of BRAND_SOCIAL_PLATFORMS) expect(BRAND_SOCIAL_HOSTS[platform].length).toBeGreaterThan(0);
  });

  it('recognises only the listed platforms', () => {
    expect(isBrandSocialPlatform('THREADS')).toBe(true);
    expect(isBrandSocialPlatform('threads')).toBe(false);
    expect(isBrandSocialPlatform('MASTODON')).toBe(false);
    expect(isBrandSocialPlatform(undefined)).toBe(false);
    expect(isBrandSocialPlatform(7)).toBe(false);
  });
});

describe('isBrandSocialHost', () => {
  it('accepts the site itself and its subdomains, in any case', () => {
    expect(isBrandSocialHost('INSTAGRAM', 'instagram.com')).toBe(true);
    expect(isBrandSocialHost('INSTAGRAM', 'WWW.Instagram.com')).toBe(true);
    expect(isBrandSocialHost('FACEBOOK', 'm.facebook.com')).toBe(true);
    expect(isBrandSocialHost('X', 'twitter.com')).toBe(true);
    expect(isBrandSocialHost('TELEGRAM', 't.me')).toBe(true);
  });

  it("refuses another network's site and look-alike hosts", () => {
    expect(isBrandSocialHost('INSTAGRAM', 'facebook.com')).toBe(false);
    expect(isBrandSocialHost('INSTAGRAM', 'notinstagram.com')).toBe(false);
    expect(isBrandSocialHost('INSTAGRAM', 'instagram.com.evil.example')).toBe(false);
    expect(isBrandSocialHost('X', 'xx.com')).toBe(false);
  });
});

describe('brandSocialUrlIssue', () => {
  it('passes a full https link on the right site', () => {
    expect(brandSocialUrlIssue('YOUTUBE', 'https://www.youtube.com/@duncit', true)).toBeNull();
    expect(brandSocialUrlIssue('SNAPCHAT', ' https://www.snapchat.com/add/duncit ', true)).toBeNull();
  });

  it('asks for a link only when the platform is switched on', () => {
    expect(brandSocialUrlIssue('THREADS', '', true)).toBe('URL_REQUIRED');
    expect(brandSocialUrlIssue('THREADS', '   ', true)).toBe('URL_REQUIRED');
    expect(brandSocialUrlIssue('THREADS', '', false)).toBeNull();
  });

  it('holds a kept link to the rules even while switched off', () => {
    expect(brandSocialUrlIssue('THREADS', 'http://threads.net/@duncit', false)).toBe('NOT_HTTPS');
    expect(brandSocialUrlIssue('THREADS', 'https://instagram.com/duncit', false)).toBe('WRONG_SITE');
  });

  it('refuses plain http, a bare handle and text that is not a link', () => {
    expect(brandSocialUrlIssue('INSTAGRAM', 'http://instagram.com/duncit', true)).toBe('NOT_HTTPS');
    expect(brandSocialUrlIssue('INSTAGRAM', 'instagram.com/duncit', true)).toBe('NOT_HTTPS');
    expect(brandSocialUrlIssue('INSTAGRAM', '@duncit', true)).toBe('NOT_HTTPS');
    expect(brandSocialUrlIssue('INSTAGRAM', 'javascript:alert(1)', true)).toBe('NOT_HTTPS');
  });

  it("refuses a link on another network's site", () => {
    expect(brandSocialUrlIssue('INSTAGRAM', 'https://facebook.com/duncitapp', true)).toBe('WRONG_SITE');
  });

  it('refuses a link longer than the limit, and accepts one exactly at it', () => {
    const base = 'https://instagram.com/';
    const atLimit = base + 'a'.repeat(BRAND_SOCIAL_LIMITS.url - base.length);
    expect(brandSocialUrlIssue('INSTAGRAM', atLimit, true)).toBeNull();
    expect(brandSocialUrlIssue('INSTAGRAM', `${atLimit}a`, true)).toBe('URL_TOO_LONG');
  });
});

describe('visibleBrandSocialLinks', () => {
  it('keeps valid links in display order, trimmed, whatever order they arrive in', () => {
    expect(
      visibleBrandSocialLinks([
        { platform: 'X', url: ' https://x.com/duncit ', tooltip: ' Say hi ' },
        { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: '' },
      ]),
    ).toEqual([
      { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: '' },
      { platform: 'X', url: 'https://x.com/duncit', tooltip: 'Say hi' },
    ]);
  });

  it('drops unknown platforms, blank or bad links and repeats', () => {
    expect(
      visibleBrandSocialLinks([
        { platform: 'MASTODON' as never, url: 'https://mastodon.social/@duncit', tooltip: '' },
        { platform: 'INSTAGRAM', url: '', tooltip: '' },
        { platform: 'THREADS', tooltip: 'no link at all' },
        { platform: 'YOUTUBE', url: 'https://facebook.com/x', tooltip: '' },
        { platform: 'LINKEDIN', url: 'https://linkedin.com/company/duncit', tooltip: 'first' },
        { platform: 'LINKEDIN', url: 'https://linkedin.com/company/other', tooltip: 'second' },
        { platform: 'TELEGRAM', url: 'https://t.me/duncit' },
        { url: 'https://instagram.com/duncit' },
      ]),
    ).toEqual([
      { platform: 'LINKEDIN', url: 'https://linkedin.com/company/duncit', tooltip: 'first' },
      { platform: 'TELEGRAM', url: 'https://t.me/duncit', tooltip: '' },
    ]);
  });

  it('answers an empty list for nothing at all', () => {
    expect(visibleBrandSocialLinks(null)).toEqual([]);
    expect(visibleBrandSocialLinks(undefined)).toEqual([]);
    expect(visibleBrandSocialLinks([])).toEqual([]);
  });
});

describe('fetchBrandSocialLinks', () => {
  it('posts the public query and answers the visible links', async () => {
    const fetchImpl = answer({
      data: {
        brandSocialLinks: [
          { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: '' },
          { platform: 'PINTEREST', url: 'https://example.com/not-pinterest', tooltip: '' },
        ],
      },
    });
    await expect(fetchBrandSocialLinks(GRAPHQL, { fetchImpl })).resolves.toEqual([
      { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: '' },
    ]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(GRAPHQL);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ query: BRAND_SOCIAL_LINKS_QUERY });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('answers an empty list when every platform is switched off', async () => {
    await expect(fetchBrandSocialLinks(GRAPHQL, { fetchImpl: answer({ data: { brandSocialLinks: [] } }) })).resolves.toEqual([]);
  });

  it('warns and answers null on an HTTP error, so the caller keeps its links', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(fetchBrandSocialLinks(GRAPHQL, { fetchImpl: answer({}, { ok: false, status: 502 }) })).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[brand-social-links]'), { graphqlUrl: GRAPHQL, error: 'Error: HTTP 502' });
  });

  it('warns and answers null when the answer carries no list (a GraphQL error)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(fetchBrandSocialLinks(GRAPHQL, { fetchImpl: answer({ errors: [{ message: 'boom' }] }) })).resolves.toBeNull();
    await expect(fetchBrandSocialLinks(GRAPHQL, { fetchImpl: answer({ data: { brandSocialLinks: null } }) })).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('warns and answers null when the request itself fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(fetchBrandSocialLinks(GRAPHQL, { fetchImpl, timeoutMs: 10 })).resolves.toBeNull();
    expect(warn.mock.calls[0][1]).toEqual({ graphqlUrl: GRAPHQL, error: 'Error: offline' });
  });

  it('uses the global fetch and the default timeout when none is given', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const globalFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: { brandSocialLinks: [] } }), { status: 200 }));
    await expect(fetchBrandSocialLinks(GRAPHQL)).resolves.toEqual([]);
    expect(globalFetch).toHaveBeenCalledWith(GRAPHQL, expect.objectContaining({ method: 'POST' }));
    expect(timeout).toHaveBeenCalledWith(BRAND_SOCIAL_LINKS_TIMEOUT_MS);
  });
});
