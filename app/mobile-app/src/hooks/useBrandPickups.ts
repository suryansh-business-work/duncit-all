import { useCallback, useState } from 'react';

import { MyBrandWarehousesDocument } from '@/graphql/brand-warehouses';
import type { BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

/** One brand's pickup addresses, for picking where a listing ships from; null while they load. */
export function useBrandPickups(brandId: string) {
  const { t } = useTranslation();
  const [pickups, setPickups] = useState<BrandWarehouse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const data = await graphqlRequest(MyBrandWarehousesDocument, { brandId }, { auth: true });
    setPickups(data.myBrandPickupLocations);
    setError(null);
  }, [brandId]);
  const { refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, t('mweb.brandWarehouses.loadFailed'))),
  });
  return {
    pickups,
    error,
    refetch,
    /** A failed retry lands in `error` again; this only hands the promise off. */
    reload: () => fireAndForget(refetch()),
  };
}
