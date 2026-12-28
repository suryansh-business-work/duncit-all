import type { Translate } from './translate';
import type { ProductVariantValues } from './product-listing';

/**
 * A brand partner's listed products, as the Partner app, mWeb and the native
 * Brand Studio show them: how a listing stands, and what can be done to it.
 * Labels are literal keys so the localization gate sees them.
 */

/** The parts of a saved listing these rules read. */
export interface ListingRowSource {
  product_name?: string | null;
  listing_review_status?: string | null;
  status?: string | null;
  is_active?: boolean | null;
}

export type ListingState = 'PENDING' | 'APPROVED' | 'DENIED' | 'PAUSED';

/** An approved listing its brand switched off is PAUSED: calling it approved would read as "on sale". */
export function listingState(product: Readonly<ListingRowSource>): ListingState {
  if (product.listing_review_status === 'APPROVED') return product.is_active === false ? 'PAUSED' : 'APPROVED';
  return product.listing_review_status === 'DENIED' ? 'DENIED' : 'PENDING';
}

export const listingStateLabel = (t: Translate, state: ListingState): string =>
  ({
    PENDING: t('partners.listProductsPage.statePending'),
    APPROVED: t('partners.listProductsPage.stateApproved'),
    DENIED: t('partners.listProductsPage.stateDenied'),
    PAUSED: t('partners.listProductsPage.statePaused'),
  })[state];

/** Only a listing that is on sale, or was, can be switched off and on again. */
export const canPauseListing = (product: Readonly<ListingRowSource>): boolean =>
  product.listing_review_status === 'APPROVED' && product.status !== 'ARCHIVED';

export type ListingActionKey = 'edit' | 'settings' | 'pause' | 'resume' | 'product-ad' | 'brand-ad' | 'delete' | 'withdraw-deletion';

export interface ListingAction {
  key: ListingActionKey;
  label: string;
  danger: boolean;
  disabled: boolean;
}

interface ListingActionOptions {
  /** Holds the ECOMM_MANAGER role. The server checks it again on every change. */
  canManage: boolean;
  /** The listing's open deletion request, if any; one raised with its whole brand is withdrawn with the brand. */
  deletion?: { parent_id?: string | null } | null;
}

/** The row menu, in order. An open deletion request replaces Delete with Withdraw. */
export function listingActions(
  t: Translate,
  product: Readonly<ListingRowSource>,
  { canManage, deletion }: Readonly<ListingActionOptions>,
): ListingAction[] {
  const locked = !canManage;
  const paused = product.is_active === false;
  return [
    { key: 'edit', label: t('shell.common.edit'), danger: false, disabled: locked },
    { key: 'settings', label: t('partners.listProductsPage.settings'), danger: false, disabled: locked },
    {
      key: paused ? 'resume' : 'pause',
      label: paused ? t('partners.listProductsPage.reactivate') : t('partners.listProductsPage.pauseListing'),
      danger: false,
      disabled: locked || !canPauseListing(product),
    },
    { key: 'product-ad', label: t('partners.listProductsPage.runProductAd'), danger: false, disabled: locked },
    { key: 'brand-ad', label: t('partners.listProductsPage.runBrandAd'), danger: false, disabled: locked },
    deletion
      ? {
          key: 'withdraw-deletion',
          label: t('partners.deletionRequest.withdrawAction'),
          danger: false,
          disabled: locked || Boolean(deletion.parent_id),
        }
      : { key: 'delete', label: t('shell.common.delete'), danger: true, disabled: locked },
  ];
}

/** Who delivers the product. A value this build does not know yet shows as the server sent it. */
export function listingDeliveryLabel(t: Translate, target?: string | null): string {
  if (target === 'SHIPROCKET') return t('partners.listProductsPage.courierShiprocket');
  if (target === 'HOST') return t('partners.common.host');
  if (target === 'VENUE') return t('partners.common.venue');
  return target ?? '';
}

/** What the pause / reactivate confirmation asks. */
export function listingPauseDialog(t: Translate, product: Readonly<ListingRowSource>) {
  const vars = { vars: { name: product.product_name ?? '' } };
  return product.is_active === false
    ? {
        activating: true,
        title: t('partners.listProductsPage.reactivateTitle'),
        message: t('partners.listProductsPage.reactivateBody', vars),
        confirmLabel: t('partners.listProductsPage.reactivate'),
      }
    : {
        activating: false,
        title: t('partners.listProductsPage.pauseTitle'),
        message: t('partners.listProductsPage.pauseBody', vars),
        confirmLabel: t('partners.listProductsPage.deactivate'),
      };
}

/** The listing wizard's step names, in the order of PRODUCT_LISTING_STEP_FIELDS. */
export const listingStepLabels = (t: Translate): string[] => [
  t('partners.listProductsPage.stepCategory'),
  t('partners.listProductsPage.stepProduct'),
  t('partners.listProductsPage.stepVariants'),
  t('partners.listProductsPage.stepCommission'),
  t('partners.listProductsPage.stepDelivery'),
  t('partners.listProductsPage.stepPreview'),
];

type Parcel = Partial<Record<'length_cm' | 'breadth_cm' | 'height_cm' | 'weight_kg', number | string | null>>;

/** The parcel a variant ships in, as one line: each blank measure falls back to the product's. */
export function variantParcelLine(t: Translate, product: Readonly<Parcel>, variant: Readonly<Parcel>): string {
  const measure = (key: keyof Parcel) => Number(variant[key]) || Number(product[key]) || 0;
  return t('partners.listProductsPage.parcelLine', {
    vars: {
      length: measure('length_cm'),
      breadth: measure('breadth_cm'),
      height: measure('height_cm'),
      weight: measure('weight_kg'),
    },
  });
}

/** A key made of what the variant is: variants carry no id inside the form values. */
export const variantValuesKey = (variant: Readonly<ProductVariantValues>): string =>
  variant.option_values.map((option) => `${option.name}=${option.value}`).join('|') ||
  variant.option_label ||
  `${variant.size_label}-${variant.unit_cost}-${variant.image_urls[0] ?? ''}`;

/** The parts of a pickup address the listing's Delivery step reads. */
export interface PickupAddressSource {
  review_status: string;
  is_active?: boolean | null;
}

/** Why a pickup address cannot be picked, or null when it can: the server refuses any that is not approved and on. */
export function pickupUnusableReason(t: Translate, address: Readonly<PickupAddressSource>): string | null {
  if (address.review_status === 'PENDING') return t('partners.listProductsPage.pickupAwaiting');
  if (address.review_status === 'REJECTED') return t('partners.listProductsPage.pickupRejected');
  return address.is_active === false ? t('partners.warehouses.inactive') : null;
}

/** Someone reads the listing tools only with the ECOMM_MANAGER role; without it, PRODUCT_ACCESS_MESSAGE_KEY says so. */
export const ECOMM_MANAGER_ROLE = 'ECOMM_MANAGER';
export const canManageProductListings = (roles?: readonly string[] | null): boolean =>
  roles?.includes(ECOMM_MANAGER_ROLE) ?? false;
