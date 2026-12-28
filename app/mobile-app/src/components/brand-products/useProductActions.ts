import { useState, type ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { listingActions, type ListingActionKey } from '@duncit/forms/schemas';

import type { DeskAction } from '@/components/brand-studio/DeskActionsSheet';
import { AdKind, CatalogDeletionKind } from '@/generated/graphql/graphql';
import type { BrandProduct, BrandProductsDesk } from '@/hooks/useBrandProducts';
import type { BrandDeletionTarget } from '@/hooks/useCatalogDeletionRequest';
import { useTranslation } from '@/hooks/useTranslation';
import type { PendingProductChange } from './ProductConfirmDialog';

const ICONS: Readonly<Record<ListingActionKey, ComponentProps<typeof MaterialIcons>['name']>> = {
  edit: 'edit',
  settings: 'settings',
  pause: 'pause-circle-outline',
  resume: 'play-circle-outline',
  'product-ad': 'campaign',
  'brand-ad': 'storefront',
  delete: 'delete-outline',
  'withdraw-deletion': 'restore',
};

interface Doors {
  onEdit: (productId: string) => void;
  onSettings: (productId: string) => void;
}

/** Which of a listing's sheets is open; one at a time. */
export type ProductSheet =
  | { kind: 'menu'; product: BrandProduct }
  | { kind: 'confirm'; pending: PendingProductChange }
  | { kind: 'deletion'; target: BrandDeletionTarget }
  | { kind: 'ad'; product: BrandProduct; adKind: AdKind };

/**
 * A listing's row menu and what each entry opens. The entries are the shared
 * ones, so the phone has no action the Partner app lacks. RN twin of
 * `useListingManager` in `@duncit/brand-studio`.
 */
export function useProductActions(desk: BrandProductsDesk, { onEdit, onSettings }: Doors) {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<ProductSheet | null>(null);

  const itemsFor = (product: BrandProduct): DeskAction<ListingActionKey>[] =>
    // The page itself is kept to ECOMM_MANAGER, so everyone here may manage.
    listingActions(t, product, { canManage: true, deletion: desk.deletionFor(product) }).map(
      ({ key, label, danger, disabled }) => ({
        key,
        label,
        icon: ICONS[key],
        destructive: danger,
        disabled,
      }),
    );

  const startDelete = (product: BrandProduct) =>
    setSheet(
      product.listing_review_status === 'APPROVED'
        ? {
            kind: 'deletion',
            target: {
              kind: CatalogDeletionKind.Product,
              id: product.id,
              name: product.product_name,
            },
          }
        : { kind: 'confirm', pending: { kind: 'delete', product } },
    );

  const startWithdraw = (product: BrandProduct) => {
    const request = desk.deletionFor(product);
    setSheet(request && { kind: 'confirm', pending: { kind: 'withdraw', product, request } });
  };

  const pick = (product: BrandProduct, key: ListingActionKey) => {
    desk.say(null);
    setSheet(null);
    const pause = () => setSheet({ kind: 'confirm', pending: { kind: 'pause', product } });
    const runAd = (adKind: AdKind) => () => setSheet({ kind: 'ad', product, adKind });
    const handlers: Record<ListingActionKey, () => void> = {
      edit: () => onEdit(product.id),
      settings: () => onSettings(product.id),
      pause,
      resume: pause,
      'product-ad': runAd(AdKind.ProductAd),
      'brand-ad': runAd(AdKind.BrandAd),
      delete: () => startDelete(product),
      'withdraw-deletion': () => startWithdraw(product),
    };
    handlers[key]();
  };

  /** Runs the change the partner said yes to. */
  const confirm = (pending: PendingProductChange) => {
    if (pending.kind === 'withdraw') return desk.withdrawDeletion(pending.product, pending.request);
    return pending.kind === 'pause'
      ? desk.togglePause(pending.product)
      : desk.deleteListing(pending.product);
  };

  return {
    sheet,
    itemsFor,
    pick,
    confirm,
    openMenu: (product: BrandProduct) => setSheet({ kind: 'menu', product }),
    close: () => setSheet(null),
    adSubmitted: (trace: string) => {
      setSheet(null);
      const text = trace
        ? t('partners.listProductsPage.adSubmittedTrace', { vars: { trace } })
        : t('partners.listProductsPage.adSubmitted');
      desk.say({ tone: 'success', text });
    },
  };
}

export type ProductActions = ReturnType<typeof useProductActions>;
