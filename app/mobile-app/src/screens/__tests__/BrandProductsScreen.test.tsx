import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';

import { PRODUCT } from '@/components/brand-products/__mocks__/brandProduct';
import { useProductActions } from '@/components/brand-products/useProductActions';
import {
  AdKind,
  CatalogDeletionKind,
  CatalogDeletionStatus,
  ProductListingReviewStatus,
} from '@/generated/graphql/graphql';
import {
  AdPricingDocument,
  BrandProductsTableDocument,
  DeleteProductListingDocument,
  SetProductActiveDocument,
  SubmitAdRequestDocument,
  UpdateProductQuantityDocument,
} from '@/graphql/brand-products';
import {
  CatalogDeletionPreviewDocument,
  MyCatalogDeletionRequestsDocument,
  RequestCatalogDeletionDocument,
  WithdrawCatalogDeletionDocument,
} from '@/graphql/catalog-deletion';
import type { BrandProductsDesk } from '@/hooks/useBrandProducts';
import { BrandProductsScreen } from '@/screens/BrandProductsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigation = {
  canGoBack: () => true,
  goBack: jest.fn(),
  navigate: jest.fn(),
  setParams: jest.fn(),
};
let mockParams: { brandId: string; notice?: string };
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (run: () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react');
    mockFocus = run;
    useEffect(run, [run]);
  },
}));
// The upload, the date picker and the slider have their own suites.
let mockUploaded: (url: string) => void;
const mockPick = jest.fn().mockResolvedValue(undefined);
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: (_folder: string, uploaded: (url: string) => void) => {
    mockUploaded = uploaded;
    return {
      uploading: false,
      pending: null,
      pick: mockPick,
      confirm: jest.fn(),
      cancel: jest.fn(),
    };
  },
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
jest.mock('@/components/media-crop/MediaCropDialog', () => ({ MediaCropDialog: () => null }));
jest.mock('@/components/venue-availability/DateTimePickerField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    DateTimePickerField: (props: { testID: string; onChange: (date: Date) => void }) => (
      <T testID={props.testID} onPress={() => props.onChange(new Date('2099-01-05T10:00:00Z'))} />
    ),
  };
});
jest.mock('@/components/AppSlider', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    AppSlider: (props: { testID: string; onValueChange: (value: number[]) => void }) => (
      <T testID={props.testID} onPress={() => props.onValueChange([10])} />
    ),
  };
});

const mockRequest = graphqlRequest as jest.Mock;
type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
let handlers: Map<unknown, Handler>;
let rows: Record<string, unknown>[];
let total: number;
let requests: Record<string, unknown>[];
const calls = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const fail = (message: string) => () => {
  throw new Error(message);
};
/** Waits until something leaves the screen, without printing the whole tree when it has not yet. */
const gone = (id: string) =>
  waitFor(() => {
    if (screen.queryByTestId(id)) throw new Error(`${id} is still shown`);
  });
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (name: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(`field-${name}`), text);

const REVIEWING = {
  ...PRODUCT,
  id: 'p2',
  product_name: 'Leash',
  image_url: '',
  images: [],
  size_label: '',
  inventory_count: 2,
  available_count: 2,
  notify_low_stock: true,
  listing_review_status: ProductListingReviewStatus.Pending,
};
const PAUSED = { ...PRODUCT, id: 'p3', product_name: 'Bowl', image_url: '', is_active: false };
const DENIED = {
  ...PRODUCT,
  id: 'p4',
  product_name: 'Bone',
  listing_review_status: ProductListingReviewStatus.Denied,
};
const OPEN_REQUEST = {
  id: 'r1',
  kind: CatalogDeletionKind.Product,
  brand_id: 'b1',
  product_id: 'p1',
  parent_id: null,
  status: CatalogDeletionStatus.Approved,
  scheduled_for: '2026-12-20',
  blocked_reason: null,
};
const PRICING = {
  auto_per_day: 100,
  home_bottom_per_day: 300,
  sidebar_per_day: 120,
  explore_scroll_per_day: 200,
  status_per_day: 90,
  venue_list_per_day: 80,
  club_list_per_day: 80,
  pod_list_per_day: 80,
  pod_details_per_day: 150,
  currency_symbol: '₹',
  min_days: 3,
  max_days: 30,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { brandId: 'b1' };
  rows = [PRODUCT, REVIEWING, PAUSED, DENIED];
  total = 4;
  requests = [];
  handlers = new Map<unknown, Handler>([
    [
      BrandProductsTableDocument,
      () => ({ myProductListingsTable: { total, page_size: 10, rows } }),
    ],
    [MyCatalogDeletionRequestsDocument, () => ({ myCatalogDeletionRequests: requests })],
    [AdPricingDocument, () => ({ adPricing: PRICING })],
  ]);
  mockRequest.mockImplementation((doc: unknown, vars: Vars) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars))
      : Promise.reject(new Error('unexpected operation'));
  });
});

const openList = async () => {
  renderWithProviders(<BrandProductsScreen />);
  await screen.findByTestId('product-row-p1');
};
const pickAction = (id: string, key: string) => {
  press(`product-menu-${id}`);
  press(`product-action-${key}`);
};

describe('the listings', () => {
  it('shows where each stands, its stock, and warns when it runs low', async () => {
    await openList();
    expect(calls(BrandProductsTableDocument)[0][1]).toMatchObject({
      brandId: 'b1',
      query: { page: 1, sort_by: 'updated_at' },
    });
    expect(screen.getByTestId('product-state-p1')).toHaveTextContent('Approved');
    expect(screen.getByTestId('product-state-p2')).toHaveTextContent('Pending');
    expect(screen.getByTestId('product-state-p3')).toHaveTextContent('Paused');
    expect(screen.getByTestId('product-state-p4')).toHaveTextContent('Denied');
    expect(screen.getByTestId('product-row-p1')).toHaveTextContent(/₹499/);
    expect(screen.getByTestId('product-row-p2')).toHaveTextContent(/No size/);
    expect(screen.getByTestId('product-low-stock-p2')).toBeTruthy();
    expect(screen.queryByTestId('product-low-stock-p1')).toBeNull();
  });

  it('opens a listing, its editor, its settings, and a new one', async () => {
    await openList();
    press('product-open-p1');
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('BrandProductDetail', {
      brandId: 'b1',
      productId: 'p1',
    });
    pickAction('p1', 'edit');
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('BrandProductEditor', {
      brandId: 'b1',
      productId: 'p1',
    });
    pickAction('p1', 'settings');
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('BrandProductSettings', {
      brandId: 'b1',
      productId: 'p1',
    });
    press('brand-products-add');
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('BrandProductEditor', {
      brandId: 'b1',
    });
  });

  it('pages through a long list, searches it, and says when there is none', async () => {
    total = 25;
    await openList();
    press('brand-products-pager-next');
    await waitFor(() =>
      expect(calls(BrandProductsTableDocument).at(-1)![1]).toMatchObject({ query: { page: 2 } }),
    );
    press('brand-products-pager-prev');
    await waitFor(() =>
      expect(calls(BrandProductsTableDocument).at(-1)![1]).toMatchObject({ query: { page: 1 } }),
    );
    rows = [];
    total = 0;
    fireEvent.changeText(screen.getByTestId('brand-products-search'), 'zebra');
    expect(await screen.findByTestId('brand-products-empty')).toBeTruthy();
    expect(calls(BrandProductsTableDocument).at(-1)![1]).toMatchObject({
      query: { page: 1, search: 'zebra' },
    });
  });

  it('offers Retry when it cannot load', async () => {
    const answer = handlers.get(BrandProductsTableDocument)!;
    handlers.set(BrandProductsTableDocument, fail('Server down'));
    renderWithProviders(<BrandProductsScreen />);
    expect(await screen.findByTestId('brand-products-error')).toHaveTextContent(/Server down/);
    handlers.set(BrandProductsTableDocument, answer);
    press('brand-products-retry');
    expect(await screen.findByTestId('product-row-p1')).toBeTruthy();
  });

  it.each([
    ['submitted', /Product submitted/],
    ['updated', /Product updated/],
  ])('says a listing was %s when the editor returns here', async (notice, words) => {
    mockParams = { brandId: 'b1', notice };
    await openList();
    expect(screen.getByTestId('brand-products-notice')).toHaveTextContent(words);
    expect(mockNavigation.setParams).toHaveBeenCalledWith({ notice: undefined });
  });

  it('reads the list again when the screen comes back', async () => {
    await openList();
    rows = [{ ...PRODUCT, inventory_count: 99 }];
    act(() => mockFocus());
    await waitFor(() =>
      expect(screen.getByTestId('field-product-quantity-p1').props.value).toBe('99'),
    );
  });
});

describe('changing a listing', () => {
  it('saves a quantity typed as digits only', async () => {
    handlers.set(UpdateProductQuantityDocument, () => ({
      updateMyProductListingQuantity: PRODUCT,
    }));
    await openList();
    type('product-quantity-p1', '1x2');
    press('product-quantity-p1-save');
    await waitFor(() =>
      expect(screen.getByTestId('brand-products-notice')).toHaveTextContent('Quantity updated.'),
    );
    expect(calls(UpdateProductQuantityDocument)[0][1]).toEqual({ id: 'p1', quantity: 12 });
  });

  it('pauses a live listing and puts a paused one back', async () => {
    handlers.set(SetProductActiveDocument, () => ({ setMyProductListingActive: PRODUCT }));
    await openList();
    pickAction('p1', 'pause');
    expect(screen.getByText(/Cotton collar will be hidden from the shop/)).toBeTruthy();
    press('product-pause-confirm-confirm');
    expect(await screen.findByText('Product visibility updated.')).toBeTruthy();
    expect(calls(SetProductActiveDocument)[0][1]).toEqual({ id: 'p1', active: false });
    pickAction('p3', 'resume');
    expect(screen.getByText(/Bowl will be visible/)).toBeTruthy();
    press('product-pause-confirm-confirm');
    await waitFor(() =>
      expect(calls(SetProductActiveDocument)[1][1]).toEqual({ id: 'p3', active: true }),
    );
  });

  it('cannot pause a listing still in review', async () => {
    await openList();
    pickAction('p2', 'pause');
    expect(screen.queryByTestId('product-pause-confirm-confirm')).toBeNull();
    expect(screen.getByTestId('product-actions-sheet')).toBeTruthy();
  });

  it('deletes a listing in review outright, and says why when refused', async () => {
    handlers.set(DeleteProductListingDocument, fail('Has open orders'));
    await openList();
    pickAction('p2', 'delete');
    press('product-delete-confirm-cancel');
    expect(calls(DeleteProductListingDocument)).toHaveLength(0);
    pickAction('p2', 'delete');
    press('product-delete-confirm-confirm');
    expect(await screen.findByText('Has open orders')).toBeTruthy();
    handlers.set(DeleteProductListingDocument, () => ({ deleteMyProductListing: true }));
    pickAction('p2', 'delete');
    press('product-delete-confirm-confirm');
    expect(await screen.findByText('Product listing deleted.')).toBeTruthy();
    expect(calls(DeleteProductListingDocument).at(-1)![1]).toEqual({ id: 'p2' });
  });

  it('asks for a live listing’s deletion by request', async () => {
    handlers.set(CatalogDeletionPreviewDocument, () => ({
      catalogDeletionPreview: {
        kind: CatalogDeletionKind.Product,
        window: { earliest: '2026-12-10', latest: '2027-01-10' },
        impact: { open_orders: 0, open_returns: 0, orders: [], products: [] },
      },
    }));
    handlers.set(RequestCatalogDeletionDocument, () => {
      requests = [OPEN_REQUEST];
      return { requestCatalogDeletion: { id: 'r1' } };
    });
    await openList();
    pickAction('p1', 'delete');
    fireEvent.press(await screen.findByTestId('deletion-request-submit'));
    const row = screen.getByTestId('product-row-p1');
    expect(await within(row).findByTestId('deletion-chip')).toBeTruthy();
    expect(calls(CatalogDeletionPreviewDocument)[0][1]).toEqual({
      kind: CatalogDeletionKind.Product,
      targetId: 'p1',
    });
    expect(screen.getByTestId('brand-products-notice')).toBeTruthy();
  });

  it('says where each open request stands, and ignores one that has closed', async () => {
    const request = (id: string, over: object) => ({
      ...OPEN_REQUEST,
      id: `r-${id}`,
      product_id: id,
      ...over,
    });
    requests = [
      request('p1', { status: CatalogDeletionStatus.Pending }),
      request('p1', { id: 'older' }),
      request('p3', { blocked_reason: '2 orders to deliver' }),
      request('p4', { status: CatalogDeletionStatus.Withdrawn }),
      { ...OPEN_REQUEST, id: 'r-b', kind: CatalogDeletionKind.Brand, product_id: null },
    ];
    await openList();
    const chip = (id: string) => within(screen.getByTestId(`product-row-${id}`));
    expect(await chip('p1').findByTestId('deletion-chip')).toHaveTextContent(/review/i);
    expect(chip('p3').getByTestId('deletion-chip')).toHaveTextContent(/2 orders to deliver/);
    expect(chip('p4').queryByTestId('deletion-chip')).toBeNull();
  });

  it('withdraws an open deletion request', async () => {
    requests = [OPEN_REQUEST];
    handlers.set(WithdrawCatalogDeletionDocument, () => {
      requests = [];
      return { withdrawCatalogDeletion: { id: 'r1' } };
    });
    await openList();
    await within(screen.getByTestId('product-row-p1')).findByTestId('deletion-chip');
    pickAction('p1', 'withdraw-deletion');
    press('product-withdraw-confirm-confirm');
    await waitFor(() => expect(screen.queryAllByTestId('deletion-chip')).toHaveLength(0));
    expect(calls(WithdrawCatalogDeletionDocument)[0][1]).toEqual({ id: 'r1' });
  });

  it('asks nothing when the request closed after the menu opened', () => {
    const desk = { say: jest.fn(), deletionFor: () => null } as unknown as BrandProductsDesk;
    const { result } = renderHook(() =>
      useProductActions(desk, { onEdit: jest.fn(), onSettings: jest.fn() }),
    );
    act(() => result.current.pick(PRODUCT, 'withdraw-deletion'));
    expect(result.current.sheet).toBeNull();
  });
});

describe('running an ad', () => {
  const sent = () => calls(SubmitAdRequestDocument)[0][1].input;

  it('fills a product ad in from the listing, prices it, and sends it', async () => {
    handlers.set(SubmitAdRequestDocument, () => ({ submitAdRequest: { trace_id: 'AD-7' } }));
    await openList();
    pickAction('p1', 'product-ad');
    expect(screen.getByTestId('ad-estimate-loading')).toBeTruthy();
    expect(await screen.findByTestId('ad-estimate')).toBeTruthy();
    expect(screen.getByTestId('field-ad_title').props.value).toBe('Cotton collar');
    expect(screen.getByTestId('ad-media-preview')).toBeTruthy();
    press('ad-position-trigger');
    press('ad-position-option-HOME_BOTTOM');
    press('ad-duration');
    expect(screen.getByTestId('ad-duration-label')).toHaveTextContent(/10 days/);
    expect(screen.getByTestId('ad-estimate')).toHaveTextContent(/₹3,000/);
    press('ad-start');
    press('run-ad-submit');
    await waitFor(() =>
      expect(screen.getByTestId('brand-products-notice')).toHaveTextContent(/AD-7/),
    );
    expect(sent()).toMatchObject({
      ad_kind: AdKind.ProductAd,
      product_id: 'p1',
      position: 'HOME_BOTTOM',
      ad_type: 'IMAGE',
      duration_days: 10,
      start_at: '2099-01-05T10:00:00.000Z',
      media_url: PRODUCT.image_url,
    });
    expect(screen.queryByTestId('run-ad-sheet')).toBeNull();
  });

  it('keeps the two optional fields behind their own rows, and sends what is typed', async () => {
    handlers.set(SubmitAdRequestDocument, () => ({ submitAdRequest: { trace_id: 'AD-8' } }));
    await openList();
    pickAction('p1', 'product-ad');
    await screen.findByTestId('ad-estimate');
    expect(screen.queryByTestId('field-redirect_url')).toBeNull();
    press('ad-fold-redirect-header');
    fireEvent.changeText(screen.getByTestId('field-redirect_url'), 'https://duncit.com/x');
    press('ad-fold-audience-header');
    fireEvent.changeText(screen.getByTestId('field-target_audience'), 'Dog owners');
    press('ad-fold-redirect-header');
    expect(screen.queryByTestId('field-redirect_url')).toBeNull();
    press('ad-start');
    press('run-ad-submit');
    // Both rows validate as they are typed in, so the send waits on that first.
    await waitFor(() => expect(calls(SubmitAdRequestDocument)).toHaveLength(1), { timeout: 4000 });
    await waitFor(() => expect(screen.queryByTestId('run-ad-sheet')).toBeNull());
    expect(sent()).toMatchObject({
      redirect_url: 'https://duncit.com/x',
      target_audience: 'Dog owners',
    });
  });

  it('asks for a video afresh when the ad becomes a video', async () => {
    handlers.set(SubmitAdRequestDocument, () => ({ submitAdRequest: { trace_id: '' } }));
    await openList();
    pickAction('p1', 'brand-ad');
    await screen.findByTestId('ad-estimate');
    expect(screen.getByTestId('field-ad_title').props.value).toBe('Discover Cotton collar');
    press('ad-type-IMAGE');
    expect(screen.getByTestId('ad-media-preview')).toBeTruthy();
    press('ad-type-VIDEO');
    expect(screen.queryByTestId('ad-media-preview')).toBeNull();
    press('run-ad-submit');
    expect(await screen.findByTestId('ad-media-error')).toBeTruthy();
    expect(calls(SubmitAdRequestDocument)).toHaveLength(0);
    press('ad-media-upload');
    expect(mockPick).toHaveBeenCalledWith(1, ['videos']);
    act(() => mockUploaded('https://cdn.example.com/ad.mp4'));
    expect(screen.getByTestId('ad-media-video')).toHaveTextContent(/ad\.mp4/);
    press('run-ad-submit');
    await waitFor(() =>
      expect(screen.getByTestId('brand-products-notice')).toHaveTextContent(
        'Ad request submitted. Marketing will review it.',
      ),
    );
    expect(sent()).toMatchObject({ ad_kind: AdKind.BrandAd, ad_type: 'VIDEO' });
  });

  it('starts blank for a listing with no words or picture, and goes back to an image', async () => {
    rows = [PRODUCT, { ...REVIEWING, description: null }];
    await openList();
    pickAction('p2', 'product-ad');
    await screen.findByTestId('ad-estimate');
    expect(screen.getByTestId('field-ad_description').props.value).toBe('');
    expect(screen.queryByTestId('ad-media-preview')).toBeNull();
    press('ad-type-VIDEO');
    press('ad-type-IMAGE');
    press('ad-media-upload');
    expect(mockPick).toHaveBeenCalledWith(1, ['images']);
    press('run-ad-sheet-close');
    await gone('run-ad-sheet');
  });

  it('says when the prices or the request fail, and tries the prices again', async () => {
    handlers.set(AdPricingDocument, fail('No prices'));
    handlers.set(SubmitAdRequestDocument, fail('Too many ads'));
    await openList();
    pickAction('p1', 'product-ad');
    expect(await screen.findByTestId('ad-estimate-error')).toHaveTextContent(/No prices/);
    handlers.set(AdPricingDocument, () => ({ adPricing: PRICING }));
    press('ad-estimate-error-retry');
    expect(await screen.findByTestId('ad-estimate')).toBeTruthy();
    press('run-ad-submit');
    expect(await screen.findByTestId('run-ad-error')).toHaveTextContent('Too many ads');
    expect(screen.getByTestId('run-ad-sheet')).toBeTruthy();
  });
});
