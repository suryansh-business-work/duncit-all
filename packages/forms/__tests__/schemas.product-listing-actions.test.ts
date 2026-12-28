import { describe, expect, it } from 'vitest';
import { emptyVariant } from '../src/schemas/product-listing';
import {
  canManageProductListings,
  canPauseListing,
  listingActions,
  listingDeliveryLabel,
  listingPauseDialog,
  listingState,
  listingStateLabel,
  listingStepLabels,
  pickupUnusableReason,
  variantParcelLine,
  variantValuesKey,
} from '../src/schemas/product-listing-actions';
import { PRODUCT_LISTING_STEP_FIELDS } from '../src/schemas/product-listing';

const K = 'partners.listProductsPage.';
const t = (key: string, options?: { vars?: Record<string, unknown> }) =>
  options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key;
const approved = { product_name: 'Alpha Tee', listing_review_status: 'APPROVED', status: 'ACTIVE', is_active: true };

describe('how a listing stands', () => {
  it.each([
    [approved, 'APPROVED', 'stateApproved'],
    [{ ...approved, is_active: false }, 'PAUSED', 'statePaused'],
    [{ listing_review_status: 'DENIED', is_active: false }, 'DENIED', 'stateDenied'],
    [{ listing_review_status: 'PENDING', is_active: false }, 'PENDING', 'statePending'],
    [{}, 'PENDING', 'statePending'],
  ] as const)('%o is %s', (product, state, label) => {
    expect(listingState(product)).toBe(state);
    expect(listingStateLabel(t, state)).toBe(K + label);
  });

  it('only an approved listing that is not archived can be paused', () => {
    expect(canPauseListing(approved)).toBe(true);
    expect(canPauseListing({ ...approved, status: 'ARCHIVED' })).toBe(false);
    expect(canPauseListing({ listing_review_status: 'PENDING' })).toBe(false);
  });
});

describe('listingActions', () => {
  const byKey = (actions: ReturnType<typeof listingActions>) => Object.fromEntries(actions.map((action) => [action.key, action]));

  it('offers a manager every action on a live listing, in menu order', () => {
    const actions = listingActions(t, approved, { canManage: true });
    expect(actions.map((action) => action.key)).toEqual(['edit', 'settings', 'pause', 'product-ad', 'brand-ad', 'delete']);
    expect(actions.every((action) => !action.disabled)).toBe(true);
    expect(byKey(actions).delete).toMatchObject({ danger: true, label: 'shell.common.delete' });
  });

  it('locks every action for someone without the role', () => {
    expect(listingActions(t, approved, { canManage: false }).every((action) => action.disabled)).toBe(true);
  });

  it('offers Reactivate on a paused listing, and no pause on one still in review', () => {
    expect(byKey(listingActions(t, { ...approved, is_active: false }, { canManage: true })).resume).toMatchObject({
      label: `${K}reactivate`,
      disabled: false,
    });
    expect(byKey(listingActions(t, { listing_review_status: 'PENDING' }, { canManage: true })).pause.disabled).toBe(true);
  });

  it('replaces Delete with Withdraw, which is locked when the whole brand is being deleted', () => {
    const own = byKey(listingActions(t, approved, { canManage: true, deletion: { parent_id: null } }));
    expect(own.delete).toBeUndefined();
    expect(own['withdraw-deletion'].disabled).toBe(false);
    const withBrand = byKey(listingActions(t, approved, { canManage: true, deletion: { parent_id: 'd1' } }));
    expect(withBrand['withdraw-deletion'].disabled).toBe(true);
  });
});

describe('listingPauseDialog', () => {
  it('asks to pause a live listing and to reactivate a paused one', () => {
    expect(listingPauseDialog(t, approved)).toEqual({
      activating: false,
      title: `${K}pauseTitle`,
      message: `${K}pauseBody {"name":"Alpha Tee"}`,
      confirmLabel: `${K}deactivate`,
    });
    expect(listingPauseDialog(t, { is_active: false })).toEqual({
      activating: true,
      title: `${K}reactivateTitle`,
      message: `${K}reactivateBody {"name":""}`,
      confirmLabel: `${K}reactivate`,
    });
  });
});

describe('the wizard words', () => {
  it('names every step that has fields', () => {
    expect(listingStepLabels(t)).toHaveLength(PRODUCT_LISTING_STEP_FIELDS.length);
  });

  it.each([
    ['SHIPROCKET', `${K}courierShiprocket`],
    ['HOST', 'partners.common.host'],
    ['VENUE', 'partners.common.venue'],
    ['DRONE', 'DRONE'],
    [null, ''],
  ])('says who delivers for %s', (target, label) => {
    expect(listingDeliveryLabel(t, target)).toBe(label);
  });

  it('gives a variant its own parcel, else the product’s, else zero', () => {
    const line = variantParcelLine(t, { length_cm: '30', breadth_cm: 20, weight_kg: '0.5' }, { length_cm: 10, weight_kg: '' });
    expect(line).toBe(`${K}parcelLine {"length":10,"breadth":20,"height":0,"weight":0.5}`);
  });

  it('keys a variant by its options, then its name, then what it costs', () => {
    const options = [{ name: 'Size', value: 'M' }, { name: 'Colour', value: 'Blue' }];
    expect(variantValuesKey({ ...emptyVariant, option_values: options })).toBe('Size=M|Colour=Blue');
    expect(variantValuesKey({ ...emptyVariant, option_label: 'Gift wrap' })).toBe('Gift wrap');
    const bare = { ...emptyVariant, option_label: '', size_label: 'L', unit_cost: 499 };
    expect(variantValuesKey({ ...bare, image_urls: ['a.png'] })).toBe('L-499-a.png');
    expect(variantValuesKey({ ...bare, image_urls: [] })).toBe('L-499-');
  });

  it.each([
    [{ review_status: 'PENDING' }, `${K}pickupAwaiting`],
    [{ review_status: 'REJECTED' }, `${K}pickupRejected`],
    [{ review_status: 'APPROVED', is_active: false }, 'partners.warehouses.inactive'],
    [{ review_status: 'APPROVED', is_active: true }, null],
    [{ review_status: 'APPROVED' }, null],
  ] as const)('says why %o cannot be picked', (address, reason) => {
    expect(pickupUnusableReason(t, address)).toBe(reason);
  });

  it('opens the tools only to an Ecomm Manager', () => {
    expect(canManageProductListings(['USER', 'ECOMM_MANAGER'])).toBe(true);
    expect(canManageProductListings(['USER'])).toBe(false);
    expect(canManageProductListings(null)).toBe(false);
  });
});
