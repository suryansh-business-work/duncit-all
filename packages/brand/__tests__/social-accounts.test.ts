import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRAND_SOCIAL_PLATFORMS, brandSocialUrlIssue } from '@duncit/utils';
import { siteT } from '../src/site-i18n';
import {
  BRAND_SOCIAL_LINKS_DEFINE,
  BRAND_SOCIAL_OFFLINE_FALLBACK,
  bakedBrandSocialLinks,
  brandSocialSameAs,
  readBrandSocialLinks,
  socialLinksCopy,
} from '../src/social-accounts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const youtube = { platform: 'YOUTUBE' as const, url: 'https://www.youtube.com/@duncit', tooltip: 'Watch us' };
const instagram = { platform: 'INSTAGRAM' as const, url: 'https://www.instagram.com/duncit_app/', tooltip: '' };

describe('BRAND_SOCIAL_OFFLINE_FALLBACK', () => {
  it('is the three profiles the server seeds, each a valid link for its network, in display order', () => {
    expect(BRAND_SOCIAL_OFFLINE_FALLBACK.map((link) => link.platform)).toEqual(['FACEBOOK', 'INSTAGRAM', 'LINKEDIN']);
    for (const link of BRAND_SOCIAL_OFFLINE_FALLBACK) expect(brandSocialUrlIssue(link.platform, link.url, true)).toBeNull();
  });
});

describe('bakedBrandSocialLinks', () => {
  it('names the constant the build plugin defines', () => {
    expect(BRAND_SOCIAL_LINKS_DEFINE).toBe('__DUNCIT_BRAND_SOCIAL_LINKS__');
  });

  it('falls back to the offline list when nothing was baked in', () => {
    expect(bakedBrandSocialLinks()).toEqual(BRAND_SOCIAL_OFFLINE_FALLBACK);
  });

  it('falls back when the build could not reach the server (null)', () => {
    vi.stubGlobal(BRAND_SOCIAL_LINKS_DEFINE, null);
    expect(bakedBrandSocialLinks()).toEqual(BRAND_SOCIAL_OFFLINE_FALLBACK);
  });

  it("reads the build's answer, in display order, dropping unknown networks and bad links", () => {
    vi.stubGlobal(BRAND_SOCIAL_LINKS_DEFINE, [
      youtube,
      instagram,
      { platform: 'MYSPACE', url: 'https://myspace.com/duncit', tooltip: '' },
      { platform: 'X', url: 'https://instagram.com/not-x', tooltip: '' },
    ]);
    expect(bakedBrandSocialLinks()).toEqual([instagram, youtube]);
  });

  it('keeps an empty answer empty: Marketing switched every network off', () => {
    vi.stubGlobal(BRAND_SOCIAL_LINKS_DEFINE, []);
    expect(bakedBrandSocialLinks()).toEqual([]);
  });

  it('returns a copy, so a caller cannot change the fallback', () => {
    const links = bakedBrandSocialLinks(null);
    links.pop();
    expect(BRAND_SOCIAL_OFFLINE_FALLBACK).toHaveLength(3);
  });
});

describe('brandSocialSameAs', () => {
  it("is the build's switched-on profile addresses by default", () => {
    vi.stubGlobal(BRAND_SOCIAL_LINKS_DEFINE, [youtube]);
    expect(brandSocialSameAs()).toEqual(['https://www.youtube.com/@duncit']);
  });

  it('lists the addresses of the links it is given, and none for none', () => {
    expect(brandSocialSameAs(BRAND_SOCIAL_OFFLINE_FALLBACK)).toEqual([
      'https://facebook.com/duncitapp',
      'https://www.instagram.com/duncit_app/',
      'https://linkedin.com/company/duncit',
    ]);
    expect(brandSocialSameAs([])).toEqual([]);
  });
});

describe('socialLinksCopy', () => {
  it('words every network: the accessible name and the default hover text', () => {
    const copy = socialLinksCopy(siteT);
    expect(Object.keys(copy)).toEqual([...BRAND_SOCIAL_PLATFORMS]);
    expect(copy.INSTAGRAM).toEqual({ label: 'Instagram (opens in a new tab)', tooltip: 'Follow Duncit on Instagram' });
    expect(copy.X).toEqual({ label: 'X (opens in a new tab)', tooltip: 'Follow Duncit on X' });
    expect(copy.WHATSAPP?.tooltip).toBe('Follow Duncit on WhatsApp');
  });

  it("uses the page's translator, so server copy wins", () => {
    const t = vi.fn((key: string, options?: { vars?: Record<string, string | number> }) => `${key}|${options?.vars?.name ?? ''}`);
    const copy = socialLinksCopy(t);
    expect(copy.PINTEREST).toEqual({
      label: 'ui.brandSocial.opensInNewTab|ui.brandSocial.platforms.pinterest|',
      tooltip: 'ui.brandSocial.followOn|ui.brandSocial.platforms.pinterest|',
    });
  });
});

describe('readBrandSocialLinks', () => {
  it("answers with the server's list", async () => {
    const fetchLinks = vi.fn().mockResolvedValue([youtube]);
    await expect(readBrandSocialLinks('https://api.test/graphql', fetchLinks)).resolves.toEqual([youtube]);
    expect(fetchLinks).toHaveBeenCalledWith('https://api.test/graphql');
  });

  it('falls back to the offline list when the server does not answer', async () => {
    await expect(readBrandSocialLinks('https://api.test/graphql', vi.fn().mockResolvedValue(null))).resolves.toEqual(BRAND_SOCIAL_OFFLINE_FALLBACK);
  });

  it('does not ask when no endpoint is configured', async () => {
    const fetchLinks = vi.fn();
    await expect(readBrandSocialLinks('', fetchLinks)).resolves.toEqual(BRAND_SOCIAL_OFFLINE_FALLBACK);
    expect(fetchLinks).not.toHaveBeenCalled();
  });

  it('uses the shared fetch by default', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { brandSocialLinks: [youtube] } }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(readBrandSocialLinks('https://api.test/graphql')).resolves.toEqual([youtube]);
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/graphql', expect.objectContaining({ method: 'POST' }));
  });
});
