import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { parseApiError } from '@duncit/utils';
import { listingActions, type ListingAction, type ListingActionKey } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import ListingPauseDialog from './ListingPauseDialog';
import RunAdDialog, { type AdKind } from './RunAdDialog';
import { useProductDeletion } from './useProductDeletion';
import { UPDATE_QUANTITY, type ProductListingRow } from './queries';
import type { ListingNotice, ProductListingsProps } from './listings.types';

interface Options extends Pick<ProductListingsProps, 'brandId' | 'canManageProducts' | 'onEdit' | 'onSettings'> {
  /** Reads the list again after a change. Keep it stable. */
  refetch: () => void;
  /** The member apps' phone layout of the ad sheet. */
  foldAdOptional?: boolean;
}

/**
 * Everything a partner can do to a listing from the list: its row menu, the
 * quantity save, pausing, running an ad and deleting it. The Partner app's grid
 * and mWeb's cards both draw from it, so neither has an action the other lacks.
 */
export function useListingManager({ brandId, canManageProducts = false, onEdit, onSettings, refetch, foldAdOptional }: Options) {
  const { t } = useTranslation();
  const [updateQuantity, quantityState] = useMutation<unknown>(UPDATE_QUANTITY);
  const [pauseTarget, setPauseTarget] = useState<ProductListingRow | null>(null);
  const [adTarget, setAdTarget] = useState<{ product: ProductListingRow; kind: AdKind } | null>(null);
  const [notice, setNotice] = useState<ListingNotice | null>(null);
  const { openFor, startDelete, startWithdraw, dialogs: deletionDialogs } = useProductDeletion({ brandId, onNotice: setNotice, refetch });

  const saveQuantity = useCallback(
    async (product: ProductListingRow, quantity: number) => {
      setNotice(null);
      try {
        await updateQuantity({ variables: { product_doc_id: product.id, inventory_count: quantity } });
        setNotice({ tone: 'success', text: t('partners.listProductsPage.quantityUpdated') });
        refetch();
      } catch (updateError) {
        setNotice({ tone: 'error', text: parseApiError(updateError) });
      }
    },
    [updateQuantity, refetch, t],
  );

  const deletionFor = useCallback((product: ProductListingRow) => openFor('PRODUCT', product.id), [openFor]);
  const actionsFor = useCallback(
    (product: ProductListingRow): ListingAction[] =>
      listingActions(t, product, { canManage: canManageProducts, deletion: deletionFor(product) }),
    [t, canManageProducts, deletionFor],
  );
  const run = useCallback(
    (product: ProductListingRow, key: ListingActionKey) => {
      const handlers: Record<ListingActionKey, () => void> = {
        edit: () => onEdit(product),
        settings: () => onSettings?.(product),
        pause: () => setPauseTarget(product),
        resume: () => setPauseTarget(product),
        'product-ad': () => setAdTarget({ product, kind: 'PRODUCT_AD' }),
        'brand-ad': () => setAdTarget({ product, kind: 'BRAND_AD' }),
        delete: () => startDelete(product),
        'withdraw-deletion': () => startWithdraw(product),
      };
      handlers[key]();
    },
    [onEdit, onSettings, startDelete, startWithdraw],
  );

  const adSubmitted = (trace: string) => {
    setAdTarget(null);
    const text = trace
      ? t('partners.listProductsPage.adSubmittedTrace', { vars: { trace } })
      : t('partners.listProductsPage.adSubmitted');
    setNotice({ tone: 'success', text });
  };

  const dialogs = (
    <>
      {deletionDialogs}
      <ListingPauseDialog
        target={pauseTarget}
        onClose={() => setPauseTarget(null)}
        onDone={(outcome) => {
          setNotice(outcome);
          refetch();
        }}
      />
      <RunAdDialog
        product={adTarget?.product ?? null}
        adKind={adTarget?.kind ?? 'PRODUCT_AD'}
        open={Boolean(adTarget)}
        onClose={() => setAdTarget(null)}
        onSubmitted={adSubmitted}
        foldOptional={foldAdOptional}
      />
    </>
  );

  return {
    notice,
    /** Quantities are read-only without the role, and while one is being saved. */
    quantityLocked: !canManageProducts || quantityState.loading,
    saveQuantity,
    deletionFor,
    actionsFor,
    run,
    dialogs,
  };
}
