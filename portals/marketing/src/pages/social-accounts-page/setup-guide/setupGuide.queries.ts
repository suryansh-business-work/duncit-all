import { gql } from '@apollo/client';
import type { SocialProvider } from '../queries';

export interface SocialSetupField {
  label: string;
  required: boolean;
  secret: boolean;
}

/** The facts a network's setup guide is filled in with. Holds no key. */
export interface SocialSetupGuide {
  provider: SocialProvider;
  category: string;
  app_label: string;
  console_url: string;
  docs_url: string | null;
  callback_url: string;
  permissions: string[];
  fields: SocialSetupField[];
  webhook: { callback_url: string; objects: { object: string; fields: string[] }[] } | null;
  website_url: string;
  privacy_url: string;
  terms_url: string;
}

export interface SocialSetupGuideData {
  socialSetupGuide: SocialSetupGuide;
}

export const SOCIAL_SETUP_GUIDE = gql`
  query SocialSetupGuide($provider: SocialProvider!) {
    socialSetupGuide(provider: $provider) {
      provider
      category
      app_label
      console_url
      docs_url
      callback_url
      permissions
      fields {
        label
        required
        secret
      }
      webhook {
        callback_url
        objects {
          object
          fields
        }
      }
      website_url
      privacy_url
      terms_url
    }
  }
`;
