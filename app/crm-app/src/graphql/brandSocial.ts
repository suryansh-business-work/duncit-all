import { gql } from '@/generated/graphql';

/**
 * Duncit's own social profiles (Marketing › Social Accounts › Profile Links),
 * the same public query the CRM portal's profile menu reads. Always pass the
 * answer through `visibleBrandSocialLinks` from @duncit/utils.
 */
export const CrmAppBrandSocialLinksDocument = gql(`
  query CrmAppBrandSocialLinks {
    brandSocialLinks {
      platform
      url
      tooltip
    }
  }
`);
