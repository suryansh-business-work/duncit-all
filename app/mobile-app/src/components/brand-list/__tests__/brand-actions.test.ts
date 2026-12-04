import {
  brandActionItems,
  brandPortalPath,
  connectedCount,
  pendingChange,
} from '@/components/brand-list/brand-actions';
import {
  BrandShippingMode,
  CatalogDeletionKind,
  CatalogDeletionStatus,
  EcommBrandStatus,
} from '@/generated/graphql/graphql';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandListRow } from '@/hooks/useBrandList';

const brand = (over: Partial<BrandListRow> = {}): BrandListRow => ({
  id: 'b1',
  brand_no: 'BR-1',
  brand_name: 'Paws',
  logo_url: '',
  tagline: '',
  product_categories: [],
  status: EcommBrandStatus.Draft,
  is_active: true,
  live: false,
  shipping_mode: BrandShippingMode.OwnShiprocket,
  updated_at: '2026-11-01T00:00:00.000Z',
  completion: { percent: 40 },
  integrations: { shiprocket: { connected: false }, razorpay: { connected: false } },
  ...over,
});
const request = (over: Partial<DeletionRequestRow> = {}): DeletionRequestRow => ({
  id: 'r1',
  kind: CatalogDeletionKind.Brand,
  brand_id: 'b1',
  product_id: null,
  parent_id: null,
  status: CatalogDeletionStatus.Pending,
  scheduled_for: '2026-12-20',
  blocked_reason: '',
  ...over,
});
const keys = (items: { key: string }[]) => items.map((item) => item.key);

describe('connectedCount', () => {
  it('counts shipping and Razorpay, the Duncit courier settling shipping on its own', () => {
    expect(connectedCount(brand())).toBe(0);
    expect(connectedCount(brand({ shipping_mode: BrandShippingMode.DuncitCourier }))).toBe(1);
    expect(
      connectedCount(
        brand({ integrations: { shiprocket: { connected: true }, razorpay: { connected: true } } }),
      ),
    ).toBe(2);
  });
});

describe('brandActionItems', () => {
  it('offers setup, integrations, settings and a straight delete on a brand in setup', () => {
    const items = brandActionItems(brand(), null);
    expect(keys(items)).toEqual(['view', 'setup', 'integrations', 'settings', 'delete']);
    expect(items[1]).toMatchObject({ label: 'partners.ecommBrandPage.continueSetup' });
    expect(items.at(-1)).toMatchObject({ destructive: true });
  });

  it('adds products and pause once approved, drops integrations once both connect, and locks setup to viewing', () => {
    const live = brand({
      status: EcommBrandStatus.Approved,
      integrations: { shiprocket: { connected: true }, razorpay: { connected: true } },
    });
    const items = brandActionItems(live, null);
    expect(keys(items)).toEqual(['view', 'setup', 'products', 'pause', 'settings', 'delete']);
    expect(items[1]).toMatchObject({ label: 'partners.ecommBrandPage.view' });
    expect(items[3]).toMatchObject({
      label: 'partners.brandWizard.danger.deactivateTitle',
      icon: 'pause-circle-outline',
    });
  });

  it('offers reactivating a paused brand', () => {
    const items = brandActionItems(
      brand({ status: EcommBrandStatus.Approved, is_active: false }),
      null,
    );
    expect(items.find((item) => item.key === 'pause')).toMatchObject({
      label: 'partners.brandWizard.danger.reactivate',
      icon: 'play-circle-outline',
    });
  });

  it('views a submitted brand’s setup rather than editing it', () => {
    expect(brandActionItems(brand({ status: EcommBrandStatus.Submitted }), null)[1]).toMatchObject({
      label: 'partners.ecommBrandPage.view',
    });
  });

  it('replaces delete with withdraw while a request is open, disabled when it hangs off a parent request', () => {
    expect(keys(brandActionItems(brand(), request()))).toContain('withdraw-deletion');
    expect(keys(brandActionItems(brand(), request()))).not.toContain('delete');
    expect(brandActionItems(brand(), request()).at(-1)).toMatchObject({ disabled: false });
    expect(brandActionItems(brand(), request({ parent_id: 'p1' })).at(-1)).toMatchObject({
      disabled: true,
    });
  });
});

describe('brandPortalPath', () => {
  it('points at the Partner app page for each step the app hands over', () => {
    expect(brandPortalPath({ id: 'b1' }, 'setup')).toBe('/ecomm-brand/b1/edit');
    expect(brandPortalPath({ id: 'b1' }, 'integrations')).toBe(
      '/ecomm-brand/b1/edit?step=integration',
    );
    expect(brandPortalPath({ id: 'b1' }, 'products')).toBe('/ecomm-brand/b1/products');
    expect(brandPortalPath({ id: 'b1' }, 'settings')).toBe('/ecomm-brand/b1/settings');
  });
});

describe('pendingChange', () => {
  it('asks to confirm a pause or a delete for the brand picked', () => {
    const picked = brand();
    expect(pendingChange('pause', picked, null)).toEqual({ kind: 'pause', brand: picked });
    expect(pendingChange('delete', picked, request())).toEqual({ kind: 'delete', brand: picked });
  });

  it('withdraws the open request, and asks nothing once it has closed', () => {
    const open = request();
    expect(pendingChange('withdraw-deletion', brand(), open)).toEqual({
      kind: 'withdraw',
      brand: brand(),
      request: open,
    });
    expect(pendingChange('withdraw-deletion', brand(), null)).toBeNull();
  });
});
