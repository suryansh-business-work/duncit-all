import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { CatalogDeletionKind, type TableQueryInput } from '@/generated/graphql/graphql';
import {
  BrandProductsTableDocument,
  DeleteProductListingDocument,
  SetProductActiveDocument,
  UpdateProductQuantityDocument,
} from '@/graphql/brand-products';
import { WithdrawCatalogDeletionDocument } from '@/graphql/catalog-deletion';
import {
  useBrandDeletionRequests,
  type DeletionRequestRow,
} from '@/hooks/useBrandDeletionRequests';
import { usePagedTable } from '@/hooks/usePagedTable';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

export type BrandProduct = ResultOf<
  typeof BrandProductsTableDocument
>['myProductListingsTable']['rows'][number];

/**
 * One brand's product listings, newest change first, each with its open
 * deletion request, and the changes a partner makes from the list: quantity,
 * pausing, deleting one still in review, withdrawing a deletion request. Every
 * outcome leaves a notice. RN twin of `useListingManager` in `@duncit/brand-studio`.
 */
export function useBrandProducts(brandId: string) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (err: unknown) =>
    setNotice({ tone: 'error', text: toErrorMessage(err, t('mweb.brandOrders.actionFailed')) });
  const deletions = useBrandDeletionRequests(fail, brandId);

  const fetchPage = useCallback(
    async (query: TableQueryInput) => {
      const data = await graphqlRequest(
        BrandProductsTableDocument,
        { brandId, query },
        { auth: true },
      );
      return data.myProductListingsTable;
    },
    [brandId],
  );
  const table = usePagedTable({
    fetchPage,
    sortBy: 'updated_at',
    loadFailed: t('mweb.brandOrders.loadFailed'),
  });

  /** Runs one change, says how it went, and reads the list again. */
  const run = async (send: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ tone: 'success', text: await send() });
      table.reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const deletionChanged = (text: string) => {
    setNotice({ tone: 'success', text });
    deletions.reload();
    table.reload();
  };

  return {
    ...table,
    notice,
    busy,
    say: setNotice,
    deletionFor: (product: BrandProduct) =>
      deletions.openFor(product.id, CatalogDeletionKind.Product),
    deletionChanged,
    saveQuantity: (product: BrandProduct, quantity: number) =>
      run(async () => {
        await graphqlRequest(
          UpdateProductQuantityDocument,
          { id: product.id, quantity },
          { auth: true },
        );
        return t('partners.listProductsPage.quantityUpdated');
      }),
    /** Hide an approved listing from the shop, or put it back. */
    togglePause: (product: BrandProduct) =>
      run(async () => {
        const active = !product.is_active;
        await graphqlRequest(SetProductActiveDocument, { id: product.id, active }, { auth: true });
        return t('partners.listProductsPage.visibilityUpdated');
      }),
    /** A listing still in review goes straight away; a live one is a deletion request. */
    deleteListing: (product: BrandProduct) =>
      run(async () => {
        await graphqlRequest(DeleteProductListingDocument, { id: product.id }, { auth: true });
        return t('partners.listProductsPage.productListingDeleted');
      }),
    withdrawDeletion: (product: BrandProduct, request: DeletionRequestRow) =>
      run(async () => {
        await graphqlRequest(WithdrawCatalogDeletionDocument, { id: request.id }, { auth: true });
        deletions.reload();
        return t('partners.deletionRequest.withdrawn', { vars: { name: product.product_name } });
      }),
  };
}

export type BrandProductsDesk = ReturnType<typeof useBrandProducts>;
