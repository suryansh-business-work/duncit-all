import { describe, expect, it } from 'vitest';
import { BRAND_SOCIAL_PLATFORMS } from '@duncit/utils';
import { BRAND_SOCIAL_ICONS, socialLinkView, type SocialLinksCopy } from '../src/social-links-view';

const copy: SocialLinksCopy = {
  INSTAGRAM: { label: 'Instagram (opens in a new tab)', tooltip: 'Follow Duncit on Instagram' },
};

describe('BRAND_SOCIAL_ICONS', () => {
  it('gives every network a Font Awesome brand mark', () => {
    expect(Object.keys(BRAND_SOCIAL_ICONS).sort()).toEqual([...BRAND_SOCIAL_PLATFORMS].sort());
    expect(Object.values(BRAND_SOCIAL_ICONS).every((icon) => icon.startsWith('fa-'))).toBe(true);
    expect(BRAND_SOCIAL_ICONS.X).toBe('fa-x-twitter');
    expect(BRAND_SOCIAL_ICONS.THREADS).toBe('fa-threads');
  });
});

describe('socialLinkView', () => {
  it("draws Marketing's hover text when it wrote one", () => {
    expect(socialLinkView({ platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: '  Our reels  ' }, copy)).toEqual({
      href: 'https://www.instagram.com/duncit_app/',
      icon: 'fa-brands fa-instagram',
      label: 'Instagram (opens in a new tab)',
      title: 'Our reels',
    });
  });

  it('falls back to the default "Follow Duncit on …" when Marketing left it blank', () => {
    expect(socialLinkView({ platform: 'INSTAGRAM', url: 'https://instagram.com/x', tooltip: ' ' }, copy).title).toBe('Follow Duncit on Instagram');
  });

  it("names a network the page's copy lacks by its id, never blank", () => {
    expect(socialLinkView({ platform: 'TELEGRAM', url: 'https://t.me/duncit', tooltip: '' }, copy)).toEqual({
      href: 'https://t.me/duncit',
      icon: 'fa-brands fa-telegram',
      label: 'TELEGRAM',
      title: 'TELEGRAM',
    });
  });
});
