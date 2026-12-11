/**
 * What a valid Duncit profile link is: the server's copy of the rules the
 * Marketing form checks with (@duncit/utils' brand-social-links).
 */
import {
  BRAND_SOCIAL_HOSTS,
  BRAND_SOCIAL_LIMITS,
  BRAND_SOCIAL_PLATFORMS,
  brandSocialIssueMessage,
  brandSocialUrlIssue,
} from '../../social.profileLinks.rules';

describe('the platform list', () => {
  it('lists every major network once, each with its own sites', () => {
    expect(BRAND_SOCIAL_PLATFORMS).toEqual(['FACEBOOK', 'INSTAGRAM', 'YOUTUBE', 'THREADS', 'X', 'SNAPCHAT', 'LINKEDIN', 'WHATSAPP', 'TELEGRAM', 'PINTEREST']);
    for (const platform of BRAND_SOCIAL_PLATFORMS) expect(BRAND_SOCIAL_HOSTS[platform].length).toBeGreaterThan(0);
  });
});

describe('brandSocialUrlIssue', () => {
  it('accepts a full https link on the network or a subdomain of it', () => {
    expect(brandSocialUrlIssue('INSTAGRAM', 'https://www.instagram.com/duncit_app/', true)).toBeNull();
    expect(brandSocialUrlIssue('X', 'https://twitter.com/duncit', true)).toBeNull();
    expect(brandSocialUrlIssue('THREADS', '  https://www.threads.net/@duncit  ', true)).toBeNull();
  });

  it('needs a link only while switched on', () => {
    expect(brandSocialUrlIssue('SNAPCHAT', '', true)).toBe('URL_REQUIRED');
    expect(brandSocialUrlIssue('SNAPCHAT', '', false)).toBeNull();
  });

  it('refuses http, bare text and look-alike hosts', () => {
    expect(brandSocialUrlIssue('FACEBOOK', 'http://facebook.com/duncitapp', true)).toBe('NOT_HTTPS');
    expect(brandSocialUrlIssue('FACEBOOK', 'facebook.com/duncitapp', false)).toBe('NOT_HTTPS');
    expect(brandSocialUrlIssue('FACEBOOK', 'https://facebook.com.evil.example/x', true)).toBe('WRONG_SITE');
    expect(brandSocialUrlIssue('YOUTUBE', 'https://instagram.com/duncit', true)).toBe('WRONG_SITE');
  });

  it('refuses a link past the limit and accepts one at it', () => {
    const base = 'https://t.me/';
    const atLimit = base + 'a'.repeat(BRAND_SOCIAL_LIMITS.url - base.length);
    expect(brandSocialUrlIssue('TELEGRAM', atLimit, true)).toBeNull();
    expect(brandSocialUrlIssue('TELEGRAM', `${atLimit}a`, true)).toBe('URL_TOO_LONG');
  });
});

describe('brandSocialIssueMessage', () => {
  it('names the network and what to do, for every issue', () => {
    expect(brandSocialIssueMessage('THREADS', 'URL_REQUIRED')).toBe('THREADS: add the profile link before switching it on.');
    expect(brandSocialIssueMessage('THREADS', 'URL_TOO_LONG')).toBe('THREADS: keep the link within 300 characters.');
    expect(brandSocialIssueMessage('THREADS', 'NOT_HTTPS')).toBe('THREADS: use the full link, starting with https://.');
    expect(brandSocialIssueMessage('X', 'WRONG_SITE')).toBe('X: the link must be on x.com or twitter.com.');
  });
});
