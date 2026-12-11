/**
 * Onboarding Intro against a real database: the copy and images an Onboarding
 * Admin sets, what is left as it was, and the social links — the four networks
 * answered from Marketing › Profile Links, the website link its own.
 */
import { BrandSocialLinksModel } from '@modules/crm/marketing/social/social.profileLinks';
import { OnboardingIntroModel } from '../../onboardingIntro.model';
import { onboardingIntroService } from '../../onboardingIntro.service';

const switchedOff = () =>
  BrandSocialLinksModel.create({ key: 'default', links: [{ platform: 'INSTAGRAM', enabled: false, url: 'https://instagram.com/duncit' }] });

describe('reading', () => {
  it("creates the intro on first read: blank copy, Duncit's default card images, no website link", async () => {
    await switchedOff();
    const intro = await onboardingIntroService.get();
    expect(intro).toMatchObject({ host_intro_html: '', venue_intro_html: '', ecomm_intro_html: '', club_admin_intro_html: '' });
    expect(intro.social_handles).toEqual({ x_url: '', instagram_url: '', youtube_url: '', facebook_url: '', website_url: '' });
    for (const image of Object.values(intro.earn_card_images)) expect(image).toMatch(/^https:\/\/images\.pexels\.com\//);
    expect(await OnboardingIntroModel.countDocuments()).toBe(1);
  });

  it('reads an intro stored with empty parts as blank copy, defaults and no website link', async () => {
    await switchedOff();
    await OnboardingIntroModel.collection.insertOne({
      singleton_key: 'onboarding_intro',
      host_intro_html: null,
      venue_intro_html: null,
      ecomm_intro_html: null,
      club_admin_intro_html: null,
      social_handles: null,
      earn_card_images: null,
    });
    const intro = await onboardingIntroService.get();
    expect(intro).toMatchObject({ host_intro_html: '', venue_intro_html: '', ecomm_intro_html: '', club_admin_intro_html: '' });
    expect(intro.social_handles.website_url).toBe('');
    expect(intro.earn_card_images.club).toMatch(/^https:\/\/images\.pexels\.com\//);
  });
});

describe('saving', () => {
  it('saves every part given and keeps every part left out', async () => {
    await switchedOff();
    await onboardingIntroService.update({
      host_intro_html: '<p>Host</p>',
      venue_intro_html: '<p>Venue</p>',
      ecomm_intro_html: '<p>Shop</p>',
      club_admin_intro_html: '<p>Club</p>',
      earn_card_images: { host: 'https://cdn.duncit.com/host.jpg' },
      social_handles: { website_url: 'https://duncit.com' },
    });
    const saved = await onboardingIntroService.update({ venue_intro_html: '<p>Venue 2</p>', earn_card_images: null, social_handles: null });
    expect(saved).toMatchObject({
      host_intro_html: '<p>Host</p>',
      venue_intro_html: '<p>Venue 2</p>',
      ecomm_intro_html: '<p>Shop</p>',
      club_admin_intro_html: '<p>Club</p>',
    });
    expect(saved.earn_card_images.host).toBe('https://cdn.duncit.com/host.jpg');
    expect(saved.earn_card_images.venue).toMatch(/^https:\/\/images\.pexels\.com\//);
    expect(saved.social_handles.website_url).toBe('https://duncit.com');
  });

  it('refuses a website link that is not a full address', async () => {
    await expect(onboardingIntroService.update({ social_handles: { website_url: 'duncit.com' } })).rejects.toMatchObject({
      message: 'Validation failed',
      extensions: { code: 'BAD_USER_INPUT', errors: [expect.stringContaining('Duncit Website must be a full link')] },
    });
  });
});
