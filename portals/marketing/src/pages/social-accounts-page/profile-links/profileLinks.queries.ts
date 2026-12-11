import { gql } from '@apollo/client';
import type { BrandSocialLinkSettings } from '@duncit/gql-types';

/** Marketing → Social → Profile Links, as the server holds it. */
export type ProfileLinkSettings = Pick<BrandSocialLinkSettings, 'updated_at' | 'can_edit'> & {
  links: Pick<BrandSocialLinkSettings['links'][number], 'platform' | 'enabled' | 'url' | 'tooltip'>[];
};

export const BRAND_SOCIAL_LINK_SETTINGS = gql`
  query BrandSocialLinkSettings {
    brandSocialLinkSettings {
      links {
        platform
        enabled
        url
        tooltip
      }
      updated_at
      can_edit
    }
  }
`;

export const SAVE_BRAND_SOCIAL_LINKS = gql`
  mutation SaveBrandSocialLinks($links: [BrandSocialLinkInput!]!) {
    saveBrandSocialLinks(links: $links) {
      links {
        platform
        enabled
        url
        tooltip
      }
      updated_at
      can_edit
    }
  }
`;
