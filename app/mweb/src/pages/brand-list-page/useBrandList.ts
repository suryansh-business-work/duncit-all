import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { DeskNoticeValue } from '../brand-studio-shared/DeskNotice';
import { useDeskTable } from '../brand-studio-shared/useDeskTable';
import { useBrandDeletionRequests } from './useBrandDeletionRequests';
import {
  DELETE_MY_BRAND,
  MY_BRANDS_TABLE,
  SET_MY_BRAND_ACTIVE,
  WITHDRAW_CATALOG_DELETION,
  type BrandListRow,
  type DeletionRequestRow,
} from './queries';

export type BrandAction = 'pause' | 'delete' | 'withdraw';

/**
 * Your Brands: the partner's brands a page at a time, with pause / resume,
 * deleting a brand in setup and withdrawing a deletion request. Each outcome
 * is said once on the desk. Native twin: hooks/useBrandList.
 */
export function useBrandList() {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const [busy, setBusy] = useState<BrandAction | null>(null);
  const deletions = useBrandDeletionRequests();
  const table = useDeskTable({
    document: MY_BRANDS_TABLE,
    pageOf: (data) => data.myEcommBrandsTable,
    sortBy: 'updated_at',
  });
  const [setActive] = useMutation(SET_MY_BRAND_ACTIVE);
  const [deleteBrand] = useMutation(DELETE_MY_BRAND);
  const [withdraw] = useMutation(WITHDRAW_CATALOG_DELETION);
  const failure = (err: unknown): DeskNoticeValue => ({ tone: 'error', text: parseApiError(err, t('mweb.brandOrders.actionFailed')) });

  const run = async (action: BrandAction, send: () => Promise<string>) => {
    setBusy(action);
    setNotice(null);
    try {
      setNotice({ tone: 'success', text: await send() });
    } catch (err) {
      setNotice(failure(err));
    } finally {
      setBusy(null);
    }
  };

  const nameOf = (brand: Pick<BrandListRow, 'brand_name'>) => brand.brand_name || t('partners.ecommBrandPage.untitledBrand');
  const reloadAll = () => {
    deletions.reload();
    table.retry();
  };

  return {
    ...table,
    notice: notice ?? (deletions.error ? failure(deletions.error) : null),
    busy,
    nameOf,
    deletionFor: deletions.openFor,
    clearNotice: () => setNotice(null),
    deletionChanged: (text: string) => {
      setNotice({ tone: 'success', text });
      reloadAll();
    },
    // The answer's `id` + `is_active` update the cached row in place.
    togglePause: (brand: BrandListRow) =>
      run('pause', async () => {
        await setActive({ variables: { id: brand.id, active: brand.is_active === false } });
        return t('partners.ecommBrandPage.visibilityUpdated');
      }),
    deleteBrand: (brand: BrandListRow) =>
      run('delete', async () => {
        await deleteBrand({ variables: { id: brand.id } });
        table.retry();
        return t('partners.brandWizard.danger.deleted');
      }),
    withdrawDeletion: (brand: BrandListRow, request: DeletionRequestRow) =>
      run('withdraw', async () => {
        await withdraw({ variables: { id: request.id } });
        reloadAll();
        return t('partners.deletionRequest.withdrawn', { vars: { name: nameOf(brand) } });
      }),
  };
}
