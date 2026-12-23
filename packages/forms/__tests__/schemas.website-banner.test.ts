import { describe, expect, it } from 'vitest';
import { isBannerPagePattern, makeWebsiteBannerSchema, WEBSITE_BANNER_LIMITS as L, websiteBannerDefaults, websiteBannerMessages } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const m = websiteBannerMessages(t);
const schema = makeWebsiteBannerSchema(m);

const strip = { ...websiteBannerDefaults('STRIP'), name: 'Launch offer', text: 'First 3 months free, 0% commission' };
const page = { ...websiteBannerDefaults('PAGE'), name: 'Blog banner', heading: 'Host with Duncit' };
const issuesOf = (value: Record<string, unknown>) => {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('websiteBannerMessages', () => {
  it('reads every sentence from websiteApp.banners.form.errors, naming the limits', () => {
    expect(m.priority).toBe(`websiteApp.banners.form.errors.priority:{"max":${L.priority}}`);
    expect(m.pagesTooMany).toBe(`websiteApp.banners.form.errors.pagesTooMany:{"max":${L.pages}}`);
    expect(Object.values(m).every((text) => text.startsWith('websiteApp.banners.form.errors.'))).toBe(true);
    expect(Object.keys(m)).toHaveLength(15);
  });
});

describe('websiteBannerDefaults', () => {
  it('starts a banner switched off and closable on the main website, a strip with a gift icon', () => {
    expect(websiteBannerDefaults('STRIP')).toMatchObject({ kind: 'STRIP', enabled: false, dismissible: true, sites: ['MAIN'], icon: 'GIFT', theme: 'BRAND' });
    expect(websiteBannerDefaults('PAGE')).toMatchObject({ kind: 'PAGE', icon: 'NONE', position: 'TOP', style: 'PLAIN', pages: [] });
  });
});

describe('a top strip', () => {
  it('takes an offer with a link and a terms page', () => {
    expect(issuesOf({ ...strip, link_url: '/join', terms_url: 'https://duncit.com/terms', terms_label: 'T&C apply' })).toEqual([]);
  });

  it('needs its text, a name, a website, and both halves of its terms link', () => {
    expect(issuesOf({ ...strip, text: '  ', name: '', sites: [] })).toEqual([`name:${m.nameRequired}`, `sites:${m.sitesRequired}`, `text:${m.textRequired}`]);
    expect(issuesOf({ ...strip, terms_url: '/terms' })).toEqual([`terms_label:${m.termsLabelRequired}`]);
    expect(issuesOf({ ...strip, terms_label: 'T&C apply' })).toEqual([`terms_url:${m.termsUrlRequired}`]);
  });

  it('refuses a link a website would not open, a priority out of range and text too long', () => {
    for (const bad of ['http://duncit.com', 'join', '/a b', 'javascript:alert(1)']) expect(issuesOf({ ...strip, link_url: bad })).toEqual([`link_url:${m.link}`]);
    for (const bad of [-1, 1.5, L.priority + 1]) expect(issuesOf({ ...strip, priority: bad })).toEqual([`priority:${m.priority}`]);
    expect(issuesOf({ ...strip, text: 'x'.repeat(L.text + 1) })).toEqual([`text:${m.tooLong}`]);
  });
});

describe('a page banner', () => {
  it('a plain one needs its heading, and its button needs words', () => {
    expect(issuesOf({ ...page, pages: ['/', '/blog/*'] })).toEqual([]);
    expect(issuesOf({ ...page, heading: '', link_url: '/host' })).toEqual([`heading:${m.headingRequired}`, `link_label:${m.linkLabelRequired}`]);
  });

  it('a picture one needs an https picture and words for it, not a heading', () => {
    const image = { ...page, style: 'IMAGE', heading: '' };
    expect(issuesOf({ ...image, image_desktop: 'https://ik.imagekit.io/a.png', image_alt: 'Offer' })).toEqual([]);
    expect(issuesOf(image)).toEqual([`image_desktop:${m.imageRequired}`, `image_alt:${m.altRequired}`]);
    expect(issuesOf({ ...image, image_desktop: 'https://ik.imagekit.io/a.png', image_alt: 'Offer', image_mobile: 'http://x.png' })).toEqual([`image_mobile:${m.image}`]);
  });

  it('takes only paths as its pages, and no more than the limit', () => {
    expect(issuesOf({ ...page, pages: ['blog'] })).toEqual([`pages.0:${m.page}`]);
    expect(issuesOf({ ...page, pages: Array.from({ length: L.pages + 1 }, (_, i) => `/p${i}`) })).toEqual([`pages:${m.pagesTooMany}`]);
  });
});

describe('isBannerPagePattern', () => {
  it('is a path or a path pattern with no spaces, query or anchor', () => {
    for (const ok of ['/', '/blog', '/blog/*', '/*']) expect(isBannerPagePattern(ok)).toBe(true);
    for (const bad of ['', 'blog', '/a b', '/a\tb', '/a?b=1', '/a#top']) expect(isBannerPagePattern(bad)).toBe(false);
  });
});
