import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { brandShippingReady } from '@duncit/utils';

import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandListRow } from '@/hooks/useBrandList';

export type BrandActionKey =
  | 'view'
  | 'setup'
  | 'integrations'
  | 'products'
  | 'pause'
  | 'settings'
  | 'withdraw-deletion'
  | 'delete';

export interface BrandActionItem {
  key: BrandActionKey;
  /** A literal localization key, so the gate sees it. */
  label: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  destructive?: boolean;
  disabled?: boolean;
}

/** How many of the two go-live integrations are settled (shipping, Razorpay). */
export const connectedCount = (brand: Pick<BrandListRow, 'shipping_mode' | 'integrations'>) =>
  [
    brandShippingReady(brand.shipping_mode, brand.integrations?.shiprocket?.connected === true),
    brand.integrations?.razorpay?.connected === true,
  ].filter(Boolean).length;

/**
 * The row menu: details, setup, integrations while not settled, products and
 * pause once approved, settings, then delete — or withdraw while a deletion
 * request is open. The Partner app's brandMenuItems, item for item.
 */
export function brandActionItems(
  brand: BrandListRow,
  request: DeletionRequestRow | null,
): BrandActionItem[] {
  const approved = brand.status === EcommBrandStatus.Approved;
  const locked = brand.status === EcommBrandStatus.Submitted || approved;
  const paused = brand.is_active === false;
  const items: BrandActionItem[] = [
    { key: 'view', label: 'partners.ecommBrandPage.viewDetails', icon: 'visibility' },
    {
      key: 'setup',
      label: locked ? 'partners.ecommBrandPage.view' : 'partners.ecommBrandPage.continueSetup',
      icon: 'edit',
    },
  ];
  if (connectedCount(brand) < 2) {
    items.push({
      key: 'integrations',
      label: 'partners.ecommBrandPage.connectIntegrations',
      icon: 'link',
    });
  }
  if (approved) {
    items.push(
      { key: 'products', label: 'partners.ecommBrandPage.products', icon: 'inventory-2' },
      {
        key: 'pause',
        label: paused
          ? 'partners.brandWizard.danger.reactivate'
          : 'partners.brandWizard.danger.deactivateTitle',
        icon: paused ? 'play-circle-outline' : 'pause-circle-outline',
      },
    );
  }
  items.push({ key: 'settings', label: 'partners.ecommBrandPage.brandSettings', icon: 'settings' });
  if (request) {
    items.push({
      key: 'withdraw-deletion',
      label: 'partners.deletionRequest.withdrawAction',
      icon: 'restore',
      // A product's request that belongs to the brand's own is withdrawn with it.
      disabled: Boolean(request.parent_id),
    });
  } else {
    items.push({
      key: 'delete',
      label: 'partners.ecommBrandPage.deleteBrand',
      icon: 'delete-outline',
      destructive: true,
    });
  }
  return items;
}

/**
 * The Partner app pages the app does not draw yet — the setup wizard, a
 * brand's products and its settings — by their portal path.
 */
export const brandPortalPath = (
  brand: Pick<BrandListRow, 'id'>,
  key: 'setup' | 'integrations' | 'products' | 'settings',
) => {
  const base = `/ecomm-brand/${brand.id}`;
  if (key === 'setup') return `${base}/edit`;
  if (key === 'integrations') return `${base}/edit?step=integration`;
  return `${base}/${key}`;
};

/** The change waiting for the partner's yes. */
export type PendingBrandChange =
  | { kind: 'pause' | 'delete'; brand: BrandListRow }
  | { kind: 'withdraw'; brand: BrandListRow; request: DeletionRequestRow };

/**
 * The confirmation a menu pick asks for. Withdrawing needs the open request;
 * none when it closed after the menu opened.
 */
export function pendingChange(
  key: 'pause' | 'delete' | 'withdraw-deletion',
  brand: BrandListRow,
  request: DeletionRequestRow | null,
): PendingBrandChange | null {
  if (key !== 'withdraw-deletion') return { kind: key, brand };
  return request ? { kind: 'withdraw', brand, request } : null;
}
