import { Share, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import {
  PodsForProductDocument,
  PublicInventoryProductDocument,
  RecordProductClickDocument,
  RecordProductViewDocument,
} from '@/graphql/details';
import { ProductDetailScreen } from '@/screens/ProductDetailScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useCartStore, type CartLine } from '@/stores/cart.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockOrdering = { open: true, closed_product_ids: [] as string[] };
jest.mock('@/hooks/useShopOrdering', () => ({ useShopOrdering: () => mockOrdering }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
// Reviews load their own data and have their own suite.
jest.mock('@/components/details/ProductReviews', () => ({ ProductReviews: () => null }));
jest.mock('@/hooks/useSession', () => ({ useSession: () => ({ isAuthenticated: true }) }));
const mockBook = { selected: null as { pincode: string } | null, reload: jest.fn() };
jest.mock('@/hooks/useDeliveryAddress', () => ({ useDeliveryAddress: () => mockBook }));
const mockShipping = { quote: null as { total: number } | null };
const mockQuote = jest.fn();
jest.mock('@/hooks/useProductShippingQuote', () => ({
  useProductShippingQuote: (items: unknown, pincode: string) => {
    mockQuote(items, pincode);
    return mockShipping;
  },
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockFocus: () => void = () => undefined;
const mockNavigation = {
  canGoBack: () => true,
  goBack: mockGoBack,
  navigate: mockNavigate,
  addListener: (_event: string, listener: () => void) => {
    mockFocus = listener;
    return () => undefined;
  },
};
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { productId: 'p1' } }),
  useNavigation: () => mockNavigation,
}));

const mockRequest = graphqlRequest as jest.Mock;

const product = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  product_name: 'Yoga Mat',
  brand_id: 'b1',
  brand_name: 'FitCo',
  short_description: 'Short',
  description: 'A non-slip mat.',
  image_url: 'https://cdn/base.jpg',
  images: ['https://cdn/base1.jpg'],
  size_label: 'M',
  color: 'Blue',
  weight_kg: 1.2,
  height_cm: 2,
  length_cm: 180,
  breadth_cm: 60,
  unit_cost: 1499,
  mrp: 1799,
  expiry_date: null,
  return_window_days: 7,
  pod_shop_terms: {
    returnable: true,
    return_window_days: 7,
    ships: true,
    delivery_fee: null,
    free_delivery_above: null,
    country_of_origin: 'India',
    importer_details: '',
    warranty_terms: '',
    return_shipping: '',
    seller: {
      business_name: 'Acme Goods LLP',
      address: '1 Mill Road, Pune',
      gstin: '',
      phone: '',
      email: 'care@acme.example',
      website: '',
    },
    grievance_officer: null,
  },
  variants: [
    {
      id: 'v1',
      option_label: 'Blue / M',
      color: 'Blue',
      size_label: 'M',
      unit_cost: 1499,
      mrp: 1799,
      inventory_count: 10,
      images: ['https://cdn/v1a.jpg', 'https://cdn/v1b.jpg'],
    },
    {
      id: 'v2',
      option_label: 'Red / L',
      color: 'Red',
      size_label: 'L',
      unit_cost: 1999,
      mrp: null,
      inventory_count: 2,
      images: [],
    },
  ],
  ...over,
});

const pod = (over: Record<string, unknown> = {}) => ({
  pod_id: 'podB',
  pod_title: 'Beach Bash',
  club_slug: 'cb',
  product_name: 'Mat',
  unit_cost: 100,
  available_count: 4,
  free_delivery_above: 500,
  image_url: 'https://cdn/pod.jpg',
  ...over,
});

/** Answers each document the page asks for. */
function serve(shown: unknown = product(), pods: unknown[] = [pod()]) {
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === PublicInventoryProductDocument)
      return Promise.resolve({ publicInventoryProduct: shown });
    if (doc === PodsForProductDocument) return Promise.resolve({ podsForProduct: pods });
    return Promise.resolve({});
  });
}

async function renderPage(shown?: unknown, pods?: unknown[]) {
  serve(shown, pods);
  renderWithProviders(<ProductDetailScreen />);
  await screen.findByTestId('product-detail-name');
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const cta = () => screen.getByTestId('product-add-to-cart');
const lines = () => useCartStore.getState().lines;
const line = (over: Partial<CartLine> = {}): CartLine => ({
  pod_id: 'podB',
  pod_title: 'Beach Bash',
  club_slug: 'cb',
  product_id: 'p1',
  variant_id: 'v1',
  variant_label: 'Blue / M',
  product_name: 'Mat',
  image_url: '',
  unit_cost: 1499,
  quantity: 4,
  max_quantity: 4,
  ...over,
});

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockClear();
  mockGoBack.mockClear();
  mockQuote.mockClear();
  mockBook.reload.mockClear();
  mockBook.selected = null;
  mockShipping.quote = null;
  mockOrdering.open = true;
  useCartStore.setState({ lines: [], hydrated: true });
});

describe('ProductDetailScreen', () => {
  it('lays out the product, counts the view, and floats back, share and cart on the photo', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await renderPage();

    expect(screen.getByTestId('product-detail-brand-name')).toHaveTextContent('FitCo');
    expect(screen.getByTestId('product-detail-name')).toHaveTextContent('Yoga Mat');
    expect(screen.getByTestId('product-detail-price')).toHaveTextContent('₹1,499');
    expect(screen.getByTestId('product-detail-mrp')).toHaveTextContent('MRP ₹1,799');
    expect(screen.getByText('A non-slip mat.')).toBeOnTheScreen();
    expect(screen.getByTestId('product-detail-specs')).toBeOnTheScreen();
    // Who sells it and where it is from, as on record.
    expect(screen.getByTestId('product-seller-seller')).toHaveTextContent(/Acme Goods LLP/);
    expect(mockRequest).toHaveBeenCalledWith(
      RecordProductViewDocument,
      { productDocId: 'p1' },
      { auth: true },
    );

    press('product-detail-share');
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Yoga Mat' }));
    expect(screen.queryByTestId('product-detail-cart-count')).toBeNull();
    press('product-detail-cart');
    expect(mockNavigate).toHaveBeenCalledWith('Home', { screen: 'Cart' });
    press('product-detail-close');
    expect(mockGoBack).toHaveBeenCalled();
    share.mockRestore();
  });

  it('dots the photos as they are swiped and zooms the tapped one', async () => {
    await renderPage();
    const width = (dot: number) =>
      StyleSheet.flatten(screen.getByTestId(`product-gallery-dot-${dot}`).props.style).width;
    expect(width(0)).toBe(20);
    fireEvent(screen.getByTestId('product-gallery'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 750, y: 0 } },
    });
    expect(width(1)).toBe(20);
    press('product-detail-image-0');
    expect(screen.getByTestId('zoom-image-modal')).toBeOnTheScreen();
    press('zoom-image-close');
    expect(screen.queryByTestId('zoom-image-modal')).toBeNull();
  });

  it('swaps price, MRP and photos with the variant, and counts the pick', async () => {
    await renderPage();
    press('variant-v2');
    expect(screen.getByTestId('product-detail-price')).toHaveTextContent('₹1,999');
    // A variant is compared with its own MRP only.
    expect(screen.queryByTestId('product-detail-mrp')).toBeNull();
    // No photos of its own: the product's single one, so no dots.
    expect(screen.queryByTestId('product-gallery-dots')).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      RecordProductClickDocument,
      { productDocId: 'p1', variantId: 'v2' },
      { auth: true },
    );
  });

  it('adds the picked quantity through the cheapest pod, and says so', async () => {
    await renderPage(product(), [pod({ pod_id: 'podA', unit_cost: 120 }), pod()]);
    await screen.findByTestId('product-add-to-cart');
    expect(cta()).toHaveTextContent('Add to cart · ₹1,499');
    expect(screen.getByTestId('product-qty-less').props['aria-disabled']).toBe(true);
    press('product-qty-more');
    press('product-qty-more');
    press('product-qty-less');
    expect(screen.getByTestId('product-qty')).toHaveTextContent('2');
    expect(cta()).toHaveTextContent('Add to cart · ₹2,998');

    jest.useFakeTimers();
    try {
      press('product-add-to-cart');
      expect(lines()).toEqual([
        expect.objectContaining({
          pod_id: 'podB',
          variant_id: 'v1',
          variant_label: 'Blue / M',
          image_url: 'https://cdn/v1a.jpg',
          unit_cost: 1499,
          max_quantity: 4,
          free_delivery_above: 500,
          quantity: 2,
        }),
      ]);
      expect(screen.getByTestId('product-qty')).toHaveTextContent('1');
      expect(screen.getByTestId('product-added-notice')).toHaveTextContent('Item added', {
        exact: false,
      });
      press('product-added-go');
      expect(mockNavigate).toHaveBeenCalledWith('Home', { screen: 'Cart' });
      act(() => {
        jest.advanceTimersByTime(3000);
      });
      expect(screen.queryByTestId('product-added-notice')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
    expect(screen.getByTestId('product-detail-cart-count')).toHaveTextContent('2');
  });

  it('turns the button into "Go to cart" once the line holds all the stock', async () => {
    useCartStore.setState({ lines: [line()], hydrated: true });
    await renderPage();
    await screen.findByTestId('product-add-to-cart');
    expect(cta()).toHaveTextContent('Go to cart');
    expect(screen.getByTestId('product-qty-more').props['aria-disabled']).toBe(true);
    press('product-add-to-cart');
    expect(mockNavigate).toHaveBeenCalledWith('Home', { screen: 'Cart' });
    expect(lines()[0]?.quantity).toBe(4);
  });

  it('changes what the cart already holds from the buy bar', async () => {
    useCartStore.setState({ lines: [line({ quantity: 2 })], hydrated: true });
    await renderPage();
    await screen.findByTestId('product-add-to-cart');
    expect(screen.getByTestId('product-detail-qty')).toHaveTextContent('2');
    press('product-detail-inc');
    expect(lines()[0]?.quantity).toBe(3);
    press('product-detail-dec');
    press('product-detail-dec');
    press('product-detail-dec');
    expect(lines()).toEqual([]);
    expect(screen.queryByTestId('product-detail-qty')).toBeNull();
  });

  it('only lets the cart line come down while ordering is not open', async () => {
    mockOrdering.open = false;
    useCartStore.setState({ lines: [line({ quantity: 1 })], hydrated: true });
    await renderPage();
    await screen.findByTestId('product-add-to-cart');
    expect(screen.getByTestId('product-detail-inc').props['aria-disabled']).toBe(true);
    press('product-detail-dec');
    expect(lines()).toEqual([]);
  });

  it('holds a variant to its own stock, and says when there is none', async () => {
    await renderPage(
      product({
        variants: [{ ...product().variants[1], inventory_count: null }],
      }),
    );
    await screen.findByTestId('product-add-to-cart');
    expect(cta()).toHaveTextContent('Out of stock');
    expect(cta().props['aria-disabled']).toBe(true);
  });

  it('adds a product without variants from the pod listing', async () => {
    await renderPage(product({ variants: [], mrp: null }), [pod({ free_delivery_above: null })]);
    await screen.findByTestId('product-add-to-cart');
    press('product-add-to-cart');
    expect(lines()[0]).toEqual(
      expect.objectContaining({
        variant_id: '',
        variant_label: '',
        image_url: 'https://cdn/pod.jpg',
        unit_cost: 100,
        max_quantity: 4,
        free_delivery_above: null,
        quantity: 1,
      }),
    );
  });

  it('is view only with "Coming soon" until shop ordering opens', async () => {
    mockOrdering.open = false;
    await renderPage();
    await screen.findByTestId('product-add-to-cart');
    expect(cta()).toHaveTextContent('Coming soon');
    expect(cta().props['aria-disabled']).toBe(true);
    expect(screen.getByTestId('product-qty-more').props['aria-disabled']).toBe(true);
    expect(screen.getByTestId('product-detail-coming-soon')).toHaveTextContent(
      'Ordering opens soon.',
      { exact: false },
    );
  });

  it('shows no buy bar when no live pod stocks the product', async () => {
    await renderPage(product(), []);
    await screen.findByTestId('product-detail-no-pod');
    expect(screen.queryByTestId('product-buy-bar')).toBeNull();
    expect(mockQuote).toHaveBeenLastCalledWith([], '');
  });

  it('says the pod lookup failed, and Retry makes it buyable', async () => {
    const logError = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    serve();
    const answer = mockRequest.getMockImplementation()!;
    let fail = true;
    mockRequest.mockImplementation((doc: unknown) =>
      doc === PodsForProductDocument && fail ? Promise.reject(new Error('offline')) : answer(doc),
    );
    renderWithProviders(<ProductDetailScreen />);
    await screen.findByTestId('product-detail-pods-error');
    expect(screen.queryByTestId('product-detail-no-pod')).toBeNull();
    expect(logError).toHaveBeenCalledWith('ProductDetailScreen', 'loadPods', expect.anything());

    fail = false;
    press('product-detail-pods-error-retry');
    await screen.findByTestId('product-add-to-cart');
    expect(screen.queryByTestId('product-detail-pods-error')).toBeNull();
    logError.mockRestore();
  });

  it('tells delivery, return and seller, each with its way through', async () => {
    mockBook.selected = { pincode: '411001' };
    mockShipping.quote = { total: 80 };
    await renderPage();
    await screen.findByTestId('product-add-to-cart');
    expect(mockQuote).toHaveBeenLastCalledWith(
      [{ product_id: 'p1', pod_id: 'podB', variant_id: 'v1', quantity: 1 }],
      '411001',
    );
    expect(screen.getByText('Delivery ₹80 to 411001')).toBeOnTheScreen();
    expect(screen.getByText('Same amount at checkout')).toBeOnTheScreen();
    expect(screen.getByText('7 day return')).toBeOnTheScreen();

    press('product-fact-delivery-header');
    press('product-fact-change-address');
    expect(mockNavigate).toHaveBeenCalledWith('AddressBook');
    act(() => mockFocus());
    expect(mockBook.reload).toHaveBeenCalled();

    press('product-fact-return-header');
    press('product-fact-read-policy');
    expect(mockNavigate).toHaveBeenCalledWith('Policy', { slug: 'refund-cancellation-policy' });

    press('product-fact-seller-header');
    await act(async () => {
      press('product-fact-about-brand');
    });
    expect(screen.getByTestId('brand-detail-sheet')).toBeOnTheScreen();
    await act(async () => {
      press('brand-detail-close');
    });
    expect(screen.queryByTestId('brand-detail-sheet')).toBeNull();
    // A second tap folds the row again.
    press('product-fact-seller-header');
    expect(screen.queryByTestId('product-fact-about-brand')).toBeNull();
  });

  it('opens the brand from the "by" pill', async () => {
    await renderPage();
    expect(screen.getByTestId('product-detail-brand')).toHaveTextContent('by FitCo');
    await act(async () => {
      press('product-detail-brand');
    });
    expect(screen.getByTestId('brand-detail-sheet')).toBeOnTheScreen();
  });

  it('says free delivery, no returns, and names an unlinked brand plainly', async () => {
    mockBook.selected = { pincode: '411001' };
    mockShipping.quote = { total: 0 };
    await renderPage(
      product({
        brand_id: '',
        return_window_days: 0,
        description: '',
        short_description: '',
        variants: [],
        images: [],
        image_url: '',
      }),
    );
    expect(screen.getByText('Free delivery to 411001')).toBeOnTheScreen();
    expect(screen.getByText('No returns')).toBeOnTheScreen();
    expect(screen.getByText('No description provided.')).toBeOnTheScreen();
    expect(screen.queryByTestId('product-gallery')).toBeNull();
    press('product-fact-seller-header');
    expect(screen.queryByTestId('product-fact-about-brand')).toBeNull();
    // The pill still names the brand, with nothing to open.
    press('product-detail-brand');
    expect(screen.queryByTestId('brand-detail-sheet')).toBeNull();
    // Once over the name, once inside the opened seller row.
    expect(screen.getAllByText('FitCo')).toHaveLength(2);
  });

  it('leaves out the seller of an unbranded product and waits for a delivery charge', async () => {
    await renderPage(product({ brand_name: '' }));
    expect(screen.queryByTestId('product-fact-seller')).toBeNull();
    expect(screen.queryByTestId('product-detail-brand-name')).toBeNull();
    expect(screen.getByText('Delivery')).toBeOnTheScreen();
    expect(screen.getByText('The charge shows at checkout')).toBeOnTheScreen();
  });

  it('says the brand’s delivery fee and free-delivery offer under the delivery row', async () => {
    await renderPage(
      product({ pod_shop_terms: { ships: true, delivery_fee: 40, free_delivery_above: 500 } }),
    );
    expect(screen.getByTestId('product-fact-delivery')).toHaveTextContent(/₹40.*₹500/);
    expect(screen.queryByText('The charge shows at checkout')).toBeNull();
  });

  it('promises nothing about delivery for a product with no shop terms on record', async () => {
    await renderPage(product({ pod_shop_terms: null }));
    expect(screen.getByTestId('product-fact-delivery')).toHaveTextContent(
      /The charge shows at checkout/,
    );
    expect(screen.queryByTestId('product-seller-info')).toBeNull();
  });

  it('spins while loading, with a way back', () => {
    mockRequest.mockReturnValue(new Promise(() => undefined));
    renderWithProviders(<ProductDetailScreen />);
    expect(screen.getByTestId('product-detail-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('product-detail-share')).toBeNull();
    press('product-detail-close');
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('says when the product does not exist', async () => {
    serve(null);
    renderWithProviders(<ProductDetailScreen />);
    expect(await screen.findByTestId('product-detail-not-found')).toHaveTextContent(
      'Product not found.',
    );
  });

  it('says when the product could not be loaded, and logs it', async () => {
    const logError = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    serve();
    const answer = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation((doc: unknown) =>
      doc === PublicInventoryProductDocument ? Promise.reject(new Error('offline')) : answer(doc),
    );
    renderWithProviders(<ProductDetailScreen />);
    expect(await screen.findByTestId('product-detail-error')).toHaveTextContent(
      'Could not load this product. Please try again.',
    );
    expect(logError).toHaveBeenCalledWith('ProductDetailScreen', 'loadProduct', expect.anything());
    logError.mockRestore();
  });

  it('ignores a late pods answer after the screen closes', async () => {
    const logError = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const answers: ((value: unknown) => void)[] = [];
    mockRequest.mockImplementation(
      () =>
        new Promise((done) => {
          answers.push(done);
        }),
    );
    const view = renderWithProviders(<ProductDetailScreen />);
    view.unmount();
    await act(async () => {
      answers.forEach((answer) => answer({ podsForProduct: [pod()] }));
    });
    expect(mockRequest.mock.calls.some(([doc]) => doc === PodsForProductDocument)).toBe(true);
    expect(view.toJSON()).toBeNull();
    expect(logError).not.toHaveBeenCalled();
    logError.mockRestore();
  });
});
