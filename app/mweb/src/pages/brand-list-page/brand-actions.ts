import { brandShippingReady } from '@duncit/utils';
import type { BrandListRow, DeletionRequestRow } from './queries';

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
 * request is open. The Partner app's brandMenuItems, item for item (native
 * twin: components/brand-list/brand-actions).
 */
export function brandActionItems(brand: BrandListRow, request: DeletionRequestRow | null): BrandActionItem[] {
  const approved = brand.status === 'APPROVED';
  const locked = brand.status === 'SUBMITTED' || approved;
  const items: BrandActionItem[] = [
    { key: 'view', label: 'partners.ecommBrandPage.viewDetails' },
    { key: 'setup', label: locked ? 'partners.ecommBrandPage.view' : 'partners.ecommBrandPage.continueSetup' },
  ];
  if (connectedCount(brand) < 2) {
    items.push({ key: 'integrations', label: 'partners.ecommBrandPage.connectIntegrations' });
  }
  if (approved) {
    items.push(
      { key: 'products', label: 'partners.ecommBrandPage.products' },
      {
        key: 'pause',
        label: brand.is_active === false ? 'partners.brandWizard.danger.reactivate' : 'partners.brandWizard.danger.deactivateTitle',
      },
    );
  }
  items.push({ key: 'settings', label: 'partners.ecommBrandPage.brandSettings' });
  if (request) {
    // A product's request that belongs to the brand's own is withdrawn with it.
    items.push({ key: 'withdraw-deletion', label: 'partners.deletionRequest.withdrawAction', disabled: Boolean(request.parent_id) });
  } else {
    items.push({ key: 'delete', label: 'partners.ecommBrandPage.deleteBrand', destructive: true });
  }
  return items;
}

/** The Partner app pages mWeb does not draw — the setup wizard, a brand's products and its settings. */
export const brandPortalPath = (brand: Pick<BrandListRow, 'id'>, key: 'setup' | 'integrations' | 'products' | 'settings') => {
  const base = `/ecomm-brand/${brand.id}`;
  if (key === 'setup') return `${base}/edit`;
  if (key === 'integrations') return `${base}/edit?step=integration`;
  return `${base}/${key}`;
};

/** The change waiting for the partner's yes. */
export type PendingBrandChange =
  | { kind: 'pause' | 'delete'; brand: BrandListRow }
  | { kind: 'withdraw'; brand: BrandListRow; request: DeletionRequestRow };

/** The confirmation a menu pick asks for; none when the request closed after the menu opened. */
export function pendingChange(
  key: 'pause' | 'delete' | 'withdraw-deletion',
  brand: BrandListRow,
  request: DeletionRequestRow | null,
): PendingBrandChange | null {
  if (key !== 'withdraw-deletion') return { kind: key, brand };
  return request ? { kind: 'withdraw', brand, request } : null;
}
