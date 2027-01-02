import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';

import { MobileProductGstRatesDocument } from '@/graphql/brand-products';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';

/** The GST rates Finance has set for a product listing; null until they are read. */
export function useProductGstRates() {
  const [rates, setRates] = useState<number[] | null>(null);
  const load = useCallback(async () => {
    const data = await graphqlRequest(MobileProductGstRatesDocument, undefined, { auth: true });
    setRates(data.publicFinanceSettings.product_gst_rates);
  }, []);
  useReloadableQuery(load, {
    onError: (error) => logs.mobileApp.warn('useProductGstRates', 'load', { error }),
  });
  return rates;
}
