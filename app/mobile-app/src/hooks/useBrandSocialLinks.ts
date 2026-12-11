import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { visibleBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';

import { MobileBrandSocialLinksDocument } from '@/graphql/brand-social';
import { graphqlRequest } from '@/services/graphql.client';

export interface BrandSocialLinksState {
  /** Known networks with a valid link, in display order; empty until known. */
  links: BrandSocialLink[];
  loading: boolean;
}

/**
 * Duncit's own social profiles, read once. Public — sent without a token. A
 * failure is logged and leaves the list empty, so the row simply is not drawn.
 */
export function useBrandSocialLinks(): BrandSocialLinksState {
  const [state, setState] = useState<BrandSocialLinksState>({ links: [], loading: true });
  useEffect(() => {
    let mounted = true;
    graphqlRequest(MobileBrandSocialLinksDocument)
      .then((data) => {
        if (mounted)
          setState({ links: visibleBrandSocialLinks(data.brandSocialLinks), loading: false });
      })
      .catch((error: unknown) => {
        logs.mobileApp.error('brand-social', 'links', { error });
        if (mounted) setState({ links: [], loading: false });
      });
    return () => {
      mounted = false;
    };
  }, []);
  return state;
}
