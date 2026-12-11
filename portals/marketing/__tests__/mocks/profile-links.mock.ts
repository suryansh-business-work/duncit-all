import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { BRAND_SOCIAL_PLATFORMS } from '@duncit/utils';
import { BRAND_SOCIAL_LINK_SETTINGS, SAVE_BRAND_SOCIAL_LINKS, type ProfileLinkSettings } from '../../src/pages/social-accounts-page/profile-links/profileLinks.queries';
import type { ProfileLinkRowValues } from '../../src/pages/social-accounts-page/profile-links-form';

const rejection = (message: string) => ({ result: { errors: [new GraphQLError(message)] } });

/** Every network as the server sends it: Instagram on, the rest off and blank, unless told otherwise. */
export const makeProfileLinkSettings = (over: Partial<ProfileLinkSettings> = {}): ProfileLinkSettings => ({
  links: BRAND_SOCIAL_PLATFORMS.map((platform) =>
    platform === 'INSTAGRAM'
      ? { platform, enabled: true, url: 'https://www.instagram.com/duncit_app/', tooltip: '' }
      : { platform, enabled: false, url: '', tooltip: '' }
  ),
  updated_at: '2026-12-10T10:00:00.000Z',
  can_edit: true,
  ...over,
});

const typed = (settings: ProfileLinkSettings) => ({
  __typename: 'BrandSocialLinkSettings',
  ...settings,
  links: settings.links.map((link) => ({ __typename: 'BrandSocialLinkSetting', ...link })),
});

export const profileLinkSettingsMock = (settings: ProfileLinkSettings = makeProfileLinkSettings()): MockedResponse => ({
  request: { query: BRAND_SOCIAL_LINK_SETTINGS },
  result: { data: { brandSocialLinkSettings: typed(settings) } },
});

export const profileLinkSettingsErrorMock = (message: string): MockedResponse => ({ request: { query: BRAND_SOCIAL_LINK_SETTINGS }, ...rejection(message) });

export const saveProfileLinksMock = (links: ProfileLinkRowValues[], saved: ProfileLinkSettings): MockedResponse => ({
  request: { query: SAVE_BRAND_SOCIAL_LINKS, variables: { links } },
  result: { data: { saveBrandSocialLinks: typed(saved) } },
});

export const saveProfileLinksErrorMock = (links: ProfileLinkRowValues[], message: string): MockedResponse => ({
  request: { query: SAVE_BRAND_SOCIAL_LINKS, variables: { links } },
  ...rejection(message),
});
