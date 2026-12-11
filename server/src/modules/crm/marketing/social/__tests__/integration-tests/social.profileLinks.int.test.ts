/**
 * Profile Links against a real database: how the setting is filled the first
 * time (from Onboarding Intro, else what the websites showed), what the public
 * query hands out, and how a save changes only what it is given.
 */
import { OnboardingIntroModel } from '@modules/survey/onboardingIntro.model';
import {
  BrandSocialLinksModel,
  loadBrandSocialLinkSettings,
  publicBrandSocialLinks,
  saveBrandSocialLinks,
} from '../../social.profileLinks';
import { BRAND_SOCIAL_PLATFORMS } from '../../social.profileLinks.rules';

const USER = 'u1';
const refused = (message: string) => ({ message, extensions: { code: 'BAD_USER_INPUT' } });
const row = (links: { platform: string }[], platform: string) => links.find((link) => link.platform === platform);

describe('the first read', () => {
  it('starts from the profiles the websites showed when nothing else is set', async () => {
    const { links, updated_at } = await loadBrandSocialLinkSettings();
    expect(links.map((link) => link.platform)).toEqual([...BRAND_SOCIAL_PLATFORMS]);
    expect(updated_at).toEqual(expect.any(String));
    expect(await publicBrandSocialLinks()).toEqual([
      { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: '' },
      { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: '' },
      { platform: 'LINKEDIN', url: 'https://linkedin.com/company/duncit', tooltip: '' },
    ]);
    expect(row(links, 'THREADS')).toEqual({ platform: 'THREADS', enabled: false, url: '', tooltip: '' });
  });

  it("prefers the links an Onboarding Admin already set, and drops one the rules refuse", async () => {
    await OnboardingIntroModel.create({
      singleton_key: 'onboarding_intro',
      social_handles: {
        x_url: ' https://x.com/duncit ',
        instagram_url: 'https://instagram.com/duncit.events',
        youtube_url: 'https://facebook.com/not-youtube',
        facebook_url: '',
        website_url: 'https://duncit.com',
      },
    });
    const links = await publicBrandSocialLinks();
    expect(links.map((link) => [link.platform, link.url])).toEqual([
      ['FACEBOOK', 'https://facebook.com/duncitapp'],
      ['INSTAGRAM', 'https://instagram.com/duncit.events'],
      ['X', 'https://x.com/duncit'],
      ['LINKEDIN', 'https://linkedin.com/company/duncit'],
    ]);
    expect(row((await loadBrandSocialLinkSettings()).links, 'YOUTUBE')).toMatchObject({ enabled: false, url: '' });
  });

  it('fills the setting once, so a later Onboarding change does not reach it', async () => {
    await loadBrandSocialLinkSettings();
    await OnboardingIntroModel.create({ singleton_key: 'onboarding_intro', social_handles: { x_url: 'https://x.com/duncit' } });
    expect(row(await publicBrandSocialLinks(), 'X')).toBeUndefined();
    expect(await BrandSocialLinksModel.countDocuments()).toBe(1);
  });
});

describe('reading what is stored', () => {
  it('reads a stored document without rows as every network off, and a save fills it', async () => {
    await BrandSocialLinksModel.collection.insertOne({ key: 'default' });
    const { links } = await loadBrandSocialLinkSettings();
    expect(links.every((link) => !link.enabled && link.url === '')).toBe(true);
    const saved = await saveBrandSocialLinks([{ platform: 'PINTEREST', enabled: true, url: 'https://pin.it/duncit' }], USER);
    expect(saved.links.filter((link) => link.enabled).map((link) => link.platform)).toEqual(['PINTEREST']);
  });

  it('shows a network missing from the stored rows (added since) as off and blank', async () => {
    // Written straight to the collection, as a row saved before a network existed would be: no timestamps either.
    await BrandSocialLinksModel.collection.insertOne({ key: 'default', links: [{ platform: 'YOUTUBE', enabled: true, url: 'https://youtube.com/@duncit', tooltip: 'Watch' }] });
    const { links, updated_at } = await loadBrandSocialLinkSettings();
    expect(updated_at).toBeNull();
    expect(links).toHaveLength(BRAND_SOCIAL_PLATFORMS.length);
    expect(row(links, 'YOUTUBE')).toEqual({ platform: 'YOUTUBE', enabled: true, url: 'https://youtube.com/@duncit', tooltip: 'Watch' });
    expect(row(links, 'PINTEREST')).toEqual({ platform: 'PINTEREST', enabled: false, url: '', tooltip: '' });
  });

  it('never shows a row switched on without a link, nor one whose stored link the rules now refuse', async () => {
    await BrandSocialLinksModel.create({
      key: 'default',
      links: [
        { platform: 'X', enabled: true, url: '' },
        { platform: 'TELEGRAM', enabled: true, url: 'http://t.me/duncit' },
        { platform: 'WHATSAPP', enabled: true, url: 'https://wa.me/919999999999' },
      ],
    });
    expect(row((await loadBrandSocialLinkSettings()).links, 'X')).toMatchObject({ enabled: false });
    expect(await publicBrandSocialLinks()).toEqual([{ platform: 'WHATSAPP', url: 'https://wa.me/919999999999', tooltip: '' }]);
  });
});

describe('saving', () => {
  it('changes only the networks given, trimmed, and stamps who saved', async () => {
    await loadBrandSocialLinkSettings();
    const saved = await saveBrandSocialLinks(
      [
        { platform: 'SNAPCHAT', enabled: true, url: ' https://www.snapchat.com/add/duncit ', tooltip: ' Snap us ' },
        { platform: 'FACEBOOK', enabled: false, url: 'https://facebook.com/duncitapp', tooltip: null },
      ],
      USER
    );
    expect(row(saved.links, 'SNAPCHAT')).toEqual({ platform: 'SNAPCHAT', enabled: true, url: 'https://www.snapchat.com/add/duncit', tooltip: 'Snap us' });
    expect(row(saved.links, 'FACEBOOK')).toEqual({ platform: 'FACEBOOK', enabled: false, url: 'https://facebook.com/duncitapp', tooltip: '' });
    expect(row(saved.links, 'INSTAGRAM')).toMatchObject({ enabled: true, url: 'https://www.instagram.com/duncit_app/' });
    expect((await publicBrandSocialLinks()).map((link) => link.platform)).toEqual(['INSTAGRAM', 'SNAPCHAT', 'LINKEDIN']);
    expect((await BrandSocialLinksModel.findOne({ key: 'default' }).lean())?.updated_by).toBe(USER);
  });

  it('fills the setting first when the very first thing anybody does is save', async () => {
    const saved = await saveBrandSocialLinks([{ platform: 'THREADS', enabled: true, url: 'https://www.threads.net/@duncit' }], USER);
    expect(saved.links.filter((link) => link.enabled).map((link) => link.platform)).toEqual(['FACEBOOK', 'INSTAGRAM', 'THREADS', 'LINKEDIN']);
  });

  it('saves nothing at all for an empty list, and answers the rows as they are', async () => {
    const before = await loadBrandSocialLinkSettings();
    expect((await saveBrandSocialLinks([], USER)).links).toEqual(before.links);
  });

  it('refuses a network switched on without a link', async () => {
    await expect(saveBrandSocialLinks([{ platform: 'THREADS', enabled: true, url: '' }], USER)).rejects.toMatchObject(
      refused('THREADS: add the profile link before switching it on.')
    );
  });

  it("refuses a link on another network's site, even while switched off", async () => {
    await expect(saveBrandSocialLinks([{ platform: 'YOUTUBE', enabled: false, url: 'https://instagram.com/duncit' }], USER)).rejects.toMatchObject(
      refused('YOUTUBE: the link must be on youtube.com or youtu.be.')
    );
  });

  it('refuses hover text past the limit, a network given twice, an unknown network and unknown fields', async () => {
    await expect(saveBrandSocialLinks([{ platform: 'X', enabled: false, url: '', tooltip: 'a'.repeat(81) }], USER)).rejects.toMatchObject(
      refused('0.tooltip: keep the hover text within 80 characters')
    );
    const twice = [
      { platform: 'X', enabled: false, url: '' },
      { platform: 'X', enabled: false, url: '' },
    ];
    await expect(saveBrandSocialLinks(twice, USER)).rejects.toMatchObject(refused('links: give each network once'));
    await expect(saveBrandSocialLinks([{ platform: 'MASTODON', enabled: false, url: '' }], USER)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(saveBrandSocialLinks([{ platform: 'X', enabled: false, url: '', order: 1 }], USER)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(saveBrandSocialLinks('not a list', USER)).rejects.toMatchObject(refused(expect.stringMatching(/^links: /)));
  });

  it('leaves the stored rows untouched when a save is refused', async () => {
    const before = await loadBrandSocialLinkSettings();
    await expect(saveBrandSocialLinks([{ platform: 'INSTAGRAM', enabled: true, url: 'http://instagram.com/x' }], USER)).rejects.toThrow();
    expect((await loadBrandSocialLinkSettings()).links).toEqual(before.links);
  });
});
