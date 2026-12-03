import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { ALL_BRANDS } from '@/components/brand-studio/BrandPickerChips';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import { BrandDeletionRefundsDocument } from '@/graphql/brand-deletion-refunds';
import { MyBrandOptionsDocument } from '@/graphql/brand-warehouses';
import type { BrandOption } from '@/hooks/useBrandWarehouses';
import { usePagedTable } from '@/hooks/usePagedTable';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

export type DeletionRefundRow = ResultOf<
  typeof BrandDeletionRefundsDocument
>['myDeletionRefundsTable']['rows'][number];

/**
 * Deletion Refunds: every order a deletion request cancelled, newest first,
 * for all of the partner's brands or one of them. RN twin of the Partner app's
 * DeletionRefundsPage.
 */
export function useBrandDeletionRefunds() {
  const { t } = useTranslation();
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [brandId, setBrandId] = useState(ALL_BRANDS);

  // The picker is a convenience: without it the list still shows every brand.
  const loadBrands = useCallback(async () => {
    const data = await graphqlRequest(MyBrandOptionsDocument, undefined, { auth: true });
    setBrands(data.myEcommBrands);
  }, []);
  useReloadableQuery(loadBrands, { onError: () => setBrands([]) });

  const fetchPage = useCallback(
    async (query: TableQueryInput) => {
      const data = await graphqlRequest(
        BrandDeletionRefundsDocument,
        { query, brandId: brandId || null },
        { auth: true },
      );
      return data.myDeletionRefundsTable;
    },
    [brandId],
  );
  const table = usePagedTable({
    fetchPage,
    sortBy: 'cancelled_at',
    loadFailed: t('mweb.brandOrders.loadFailed'),
  });

  return { ...table, brands, brandId, selectBrand: setBrandId };
}
