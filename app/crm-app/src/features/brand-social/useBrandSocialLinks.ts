import { useEffect, useMemo } from 'react';
import { logs } from '@duncit/logs';
import { visibleBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';

import { CrmAppBrandSocialLinksDocument } from '@/graphql/brandSocial';
import { useGqlQuery } from '@/hooks/useGqlQuery';

export interface BrandSocialLinksState {
  /** Known networks with a valid link, in display order; empty until known. */
  links: BrandSocialLink[];
  loading: boolean;
}

const NO_VARS = {};

/**
 * Duncit's own social profiles. A failure is logged and leaves the list empty,
 * so the "Follow Duncit" row simply is not drawn.
 */
export function useBrandSocialLinks(): BrandSocialLinksState {
  const { data, loading, error } = useGqlQuery(CrmAppBrandSocialLinksDocument, NO_VARS);
  useEffect(() => {
    if (error) logs.crmApp.error('crm-app/brand-social', 'links', { error });
  }, [error]);
  const links = useMemo(() => visibleBrandSocialLinks(data?.brandSocialLinks), [data]);
  return { links, loading };
}
