import { gql } from '@/generated/graphql';

/**
 * Duncit's own social profiles (Marketing › Social Accounts › Profile Links) —
 * public, no sign-in. The same fields as `BRAND_SOCIAL_LINKS_QUERY` in
 * @duncit/utils; always pass the answer through `visibleBrandSocialLinks`.
 */
export const MobileBrandSocialLinksDocument = gql(`
  query MobileBrandSocialLinks {
    brandSocialLinks {
      platform
      url
      tooltip
    }
  }
`);
