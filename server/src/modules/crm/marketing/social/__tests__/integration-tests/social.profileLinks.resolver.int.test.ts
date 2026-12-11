/**
 * Profile Links' gate: anybody reads the switched-on list (the websites are
 * signed out), the marketing team reads the rows, and only a Super Admin or a
 * Marketing Manager saves them. Onboarding Intro's older `social_handles`
 * answers from the same setting, so an older app shows the same links.
 */
import { makeContext } from '@test/harness';
import { onboardingIntroService } from '@modules/survey/onboardingIntro.service';
import { onboardingIntroResolvers } from '@modules/survey/onboardingIntro.resolver';
import { socialProfileLinksResolvers } from '../../social.profileLinks.resolver';

const Q = socialProfileLinksResolvers.Query;
const M = socialProfileLinksResolvers.Mutation;
const forbidden = { extensions: { code: 'FORBIDDEN' } };

describe('the public list', () => {
  it('answers anybody, signed in or not', async () => {
    const links = await Q.brandSocialLinks();
    expect(links.map((link) => link.platform)).toEqual(['FACEBOOK', 'INSTAGRAM', 'LINKEDIN']);
  });
});

describe('the rows', () => {
  it('lets an editor read them but not change them', async () => {
    const settings = await Q.brandSocialLinkSettings({}, {}, makeContext({ roles: ['MARKETING_EDITOR'] }));
    expect(settings.can_edit).toBe(false);
    expect(settings.links).toHaveLength(10);
    await expect(M.saveBrandSocialLinks({}, { links: [] }, makeContext({ roles: ['MARKETING_EDITOR'] }))).rejects.toMatchObject(forbidden);
  });

  it('tells a Marketing Manager they may change them', async () => {
    expect((await Q.brandSocialLinkSettings({}, {}, makeContext({ roles: ['MARKETING_MANAGER'] }))).can_edit).toBe(true);
  });

  it("keeps a city's admin to reading, and a member out entirely", async () => {
    expect((await Q.brandSocialLinkSettings({}, {}, makeContext({ roles: ['CITY_ADMIN'] }))).can_edit).toBe(false);
    await expect(M.saveBrandSocialLinks({}, { links: [] }, makeContext({ roles: ['CITY_ADMIN'] }))).rejects.toMatchObject(forbidden);
    await expect(Q.brandSocialLinkSettings({}, {}, makeContext({ roles: ['USER'] }))).rejects.toMatchObject(forbidden);
    await expect(Q.brandSocialLinkSettings({}, {}, makeContext())).rejects.toThrow();
  });

  it('saves for a Super Admin, stamping them', async () => {
    const ctx = makeContext({ id: 'admin-1', roles: ['SUPER_ADMIN'] });
    const saved = await M.saveBrandSocialLinks({}, { links: [{ platform: 'YOUTUBE', enabled: true, url: 'https://www.youtube.com/@duncit', tooltip: '' }] }, ctx);
    expect(saved.can_edit).toBe(true);
    expect(saved.links.find((link) => link.platform === 'YOUTUBE')).toMatchObject({ enabled: true });
    expect((await Q.brandSocialLinks()).map((link) => link.platform)).toContain('YOUTUBE');
  });
});

describe("Onboarding Intro's social_handles", () => {
  const member = () => makeContext({ roles: ['USER'] });
  const onboardingAdmin = () => makeContext({ roles: ['ONBOARDING_MANAGER'] });

  it('answers the four networks from Marketing, and its own website link', async () => {
    await onboardingIntroService.update({ social_handles: { website_url: 'https://duncit.com' } });
    const intro = await onboardingIntroResolvers.Query.onboardingIntro({}, {}, member());
    expect(intro.social_handles).toEqual({
      x_url: '',
      instagram_url: 'https://www.instagram.com/duncit_app/',
      youtube_url: '',
      facebook_url: 'https://facebook.com/duncitapp',
      website_url: 'https://duncit.com',
    });
  });

  it('follows a Marketing change at once, switching off included', async () => {
    await M.saveBrandSocialLinks(
      {},
      {
        links: [
          { platform: 'X', enabled: true, url: 'https://x.com/duncit' },
          { platform: 'FACEBOOK', enabled: false, url: 'https://facebook.com/duncitapp' },
        ],
      },
      makeContext({ roles: ['MARKETING_MANAGER'] })
    );
    const { social_handles } = await onboardingIntroService.get();
    expect(social_handles.x_url).toBe('https://x.com/duncit');
    expect(social_handles.facebook_url).toBe('');
  });

  it('still accepts the deprecated network fields from an older client, without showing them', async () => {
    await Q.brandSocialLinks(); // the setting exists once anything has read it
    const saved = await onboardingIntroResolvers.Mutation.updateOnboardingIntro(
      {},
      { input: { social_handles: { youtube_url: 'https://youtube.com/@someone-else', website_url: 'https://duncit.com/about' } } },
      onboardingAdmin()
    );
    expect(saved.social_handles.youtube_url).toBe('');
    expect(saved.social_handles.website_url).toBe('https://duncit.com/about');
  });
});
