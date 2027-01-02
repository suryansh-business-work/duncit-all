import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';
import type { CommissionGstTerms } from '@duncit/utils';

import { MobileCommissionGstTermsDocument } from '@/graphql/brand-products';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';

/** Finance's choice for GST on Duncit's commission; null until it is read. */
export function useCommissionGstTerms() {
  const [terms, setTerms] = useState<CommissionGstTerms | null>(null);
  const load = useCallback(async () => {
    const data = await graphqlRequest(MobileCommissionGstTermsDocument, undefined, { auth: true });
    setTerms(data.commissionGstTerms);
  }, []);
  useReloadableQuery(load, {
    onError: (error) => logs.mobileApp.warn('useCommissionGstTerms', 'load', { error }),
  });
  return terms;
}
