import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import {
  DeleteMyBrandDocument,
  MyBrandsTableDocument,
  SetMyBrandActiveDocument,
} from '@/graphql/brand-list';
import { WithdrawCatalogDeletionDocument } from '@/graphql/catalog-deletion';
import {
  useBrandDeletionRequests,
  type DeletionRequestRow,
} from '@/hooks/useBrandDeletionRequests';
import { usePagedTable } from '@/hooks/usePagedTable';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

export type BrandListRow = ResultOf<
  typeof MyBrandsTableDocument
>['myEcommBrandsTable']['rows'][number];
export type BrandAction = 'pause' | 'delete' | 'withdraw';

/**
 * Your Brands: the partner's own brands, newest change first, each with its
 * open deletion request, and the actions that change a brand in place —
 * pausing, deleting one still in setup, and withdrawing a deletion request.
 * Every outcome leaves a notice. RN twin of the Partner app's EcommBrandPage.
 */
export function useBrandList() {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const [busy, setBusy] = useState<BrandAction | null>(null);
  const fail = (err: unknown) =>
    setNotice({ tone: 'error', text: toErrorMessage(err, t('mweb.brandOrders.actionFailed')) });
  const deletions = useBrandDeletionRequests(fail);

  const fetchPage = useCallback(async (query: TableQueryInput) => {
    const data = await graphqlRequest(MyBrandsTableDocument, { query }, { auth: true });
    return data.myEcommBrandsTable;
  }, []);
  const table = usePagedTable({
    fetchPage,
    sortBy: 'updated_at',
    loadFailed: t('mweb.brandOrders.loadFailed'),
  });

  /** Runs one action; true when the server took it. */
  const run = async (action: BrandAction, send: () => Promise<string>) => {
    setBusy(action);
    setNotice(null);
    try {
      setNotice({ tone: 'success', text: await send() });
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const nameOf = (brand: Pick<BrandListRow, 'brand_name'>) =>
    brand.brand_name || t('partners.ecommBrandPage.untitledBrand');

  return {
    ...table,
    notice,
    busy,
    nameOf,
    deletionFor: deletions.openFor,
    clearNotice: () => setNotice(null),
    /** A request was raised elsewhere (the deletion sheet): show it on the row. */
    deletionChanged: (text: string) => {
      setNotice({ tone: 'success', text });
      deletions.reload();
      table.reload();
    },
    /** Hide (or show again) an approved brand and all its products in the shop. */
    togglePause: (brand: BrandListRow) =>
      run('pause', async () => {
        const active = brand.is_active === false;
        const data = await graphqlRequest(
          SetMyBrandActiveDocument,
          { id: brand.id, active },
          { auth: true },
        );
        table.replaceRow((row) => row.id === brand.id, {
          ...brand,
          is_active: data.setMyEcommBrandActive.is_active,
        });
        return t('partners.ecommBrandPage.visibilityUpdated');
      }),
    /** Delete a brand still in setup outright (a live one goes through a deletion request). */
    deleteBrand: (brand: BrandListRow) =>
      run('delete', async () => {
        await graphqlRequest(DeleteMyBrandDocument, { id: brand.id }, { auth: true });
        table.reload();
        return t('partners.brandWizard.danger.deleted');
      }),
    withdrawDeletion: (brand: BrandListRow, request: DeletionRequestRow) =>
      run('withdraw', async () => {
        await graphqlRequest(WithdrawCatalogDeletionDocument, { id: request.id }, { auth: true });
        deletions.reload();
        table.reload();
        return t('partners.deletionRequest.withdrawn', { vars: { name: nameOf(brand) } });
      }),
  };
}
