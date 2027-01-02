import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ShopScreen, sortShopProducts, type ShopProduct } from '@/screens/ShopScreen';
import { PodsForProductDocument } from '@/graphql/details';
import { ShopProductsDocument } from '@/graphql/shop';
import { graphqlRequest } from '@/services/graphql.client';
import { useCartStore } from '@/stores/cart.store';
import { useFeatureFlagsStore } from '@/stores/feature-flags.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockOrdering = { open: true, closed_product_ids: [] as string[] };
jest.mock('@/hooks/useShopOrdering', () => ({ useShopOrdering: () => mockOrdering }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
let mockCategories: { id: string; name: string; level: string; parent_id: string | null }[] = [];
jest.mock('@/hooks/useHomeFeed', () => ({
  useHomeData: () => ({ categories: mockCategories }),
}));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));
const mockRequest = graphqlRequest as jest.Mock;

const product = (over: Partial<ShopProduct> = {}): ShopProduct =>
  ({
    id: 'p1',
    product_name: 'Alpha Tee',
    brand_name: 'Acme',
    image_url: 'http://x/a.jpg',
    images: [],
    unit_cost: 100,
    pod_available_count: 5,
    category_id: 'cat1',
    super_category_id: 'sup1',
    sub_category_id: null,
    created_at: null,
    review_summary: { average_rating: 0, total: 0 },
    ...over,
  }) as ShopProduct;

beforeEach(() => {
  jest.useFakeTimers();
  mockNavigate.mockClear();
  mockRequest.mockReset();
  useCartStore.setState({ lines: [], hydrated: true });
  // The product system flag is on, so the cart is live — yet the shop's
  // back-bar still carries no cart (it is a bottom-bar tab now).
  useFeatureFlagsStore.setState({
    data: { publicFeatureFlags: [{ key: 'is_product_visible', enabled: true }] },
  });
  mockCategories = [
    { id: 'sup1', name: 'Lifestyle', level: 'SUPER', parent_id: null },
    { id: 'sup2', name: 'Food', level: 'SUPER', parent_id: null },
    { id: 'cat1', name: 'Apparel', level: 'CATEGORY', parent_id: 'sup1' },
    { id: 'cat2', name: 'Drinks', level: 'CATEGORY', parent_id: 'sup2' },
    { id: 'sub1', name: 'Tees', level: 'SUB', parent_id: 'cat1' },
  ];
});

afterEach(() => {
  jest.useRealTimers();
});

describe('sortShopProducts', () => {
  const items = [
    product({ id: 'a', product_name: 'Zebra', unit_cost: 50 }),
    product({ id: 'b', product_name: 'Apple', unit_cost: 200 }),
  ];
  it('sorts by name, price ascending and price descending', () => {
    expect(sortShopProducts(items, 'NAME').map((p) => p.id)).toEqual(['b', 'a']);
    expect(sortShopProducts(items, 'PRICE_ASC').map((p) => p.id)).toEqual(['a', 'b']);
    expect(sortShopProducts(items, 'PRICE_DESC').map((p) => p.id)).toEqual(['b', 'a']);
  });
});

describe('ShopScreen', () => {
  it('shows the grid with ratings, and opens a product', async () => {
    mockRequest.mockResolvedValue({
      availablePodProducts: [
        product({ review_summary: { average_rating: 4.6, total: 128 } }), // p1 has a rating
        product({
          id: 'p2',
          product_name: 'Beta Mug',
          brand_name: '',
          image_url: '',
          images: ['http://x/b.jpg'], // image_url fallback → images[0]
          unit_cost: 60,
        }), // p2 has no rating (default summary total 0)
      ],
    });
    renderWithProviders(<ShopScreen />);
    expect(screen.getByTestId('shop-loading')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    expect(screen.getByText('Featured Products')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-product-rating-p1')).toBeOnTheScreen();
    expect(screen.queryByTestId('shop-product-rating-p2')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-product-p1'));
    expect(mockNavigate).toHaveBeenCalledWith('ProductDetail', { productId: 'p1' });
  });

  it('filters by super-category chip and debounced search, and sorts by price', async () => {
    mockRequest.mockResolvedValue({
      availablePodProducts: [
        product(),
        product({
          id: 'p2',
          product_name: 'Beta Mug',
          brand_name: 'Rival',
          category_id: 'cat2',
          super_category_id: 'sup2',
          unit_cost: 60,
        }),
      ],
    });
    renderWithProviders(<ShopScreen />);
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());

    // Filters live behind the filter button — reveal them first.
    fireEvent.press(screen.getByTestId('shop-filter-toggle'));

    // Super-category chip narrows to Lifestyle (p1 only; p2 is under Food).
    fireEvent.press(screen.getByTestId('shop-super-sup1'));
    expect(screen.queryByTestId('shop-product-p2')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-super-all'));

    // Sort by price ascending puts the ₹60 mug first.
    fireEvent.press(screen.getByTestId('shop-sort-PRICE_ASC'));
    expect(screen.getByTestId('shop-product-p2')).toBeOnTheScreen();

    // Debounced search: nothing filters until the pause elapses.
    fireEvent.changeText(screen.getByTestId('shop-search-input'), 'acme');
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen();
    expect(screen.queryByTestId('shop-product-p2')).toBeNull();

    // A term matching nothing shows the empty state.
    fireEvent.changeText(screen.getByTestId('shop-search-input'), 'zzz');
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(screen.getByTestId('shop-empty')).toBeOnTheScreen();
  });

  it('surfaces a load error in plain words, and Retry reloads the catalogue', async () => {
    // Only the catalogue request fails (the slider shares the mocked client).
    mockRequest.mockImplementation((doc: unknown) =>
      doc === ShopProductsDocument
        ? Promise.reject(new Error('offline'))
        : Promise.resolve({ branding: { pod_shop_slider: [] } }),
    );
    renderWithProviders(<ShopScreen />);
    await waitFor(() =>
      expect(screen.getByTestId('shop-error')).toHaveTextContent(
        'Could not load the shop. Please try again.',
      ),
    );
    expect(screen.queryByText('offline')).toBeNull();

    mockRequest.mockImplementation(() => Promise.resolve({ availablePodProducts: [product()] }));
    fireEvent.press(screen.getByTestId('shop-error-retry'));
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    expect(screen.queryByTestId('shop-error')).toBeNull();
  });

  it('shows the quick-add notice when no pod stocks the product', async () => {
    mockRequest.mockImplementation((doc: unknown) =>
      Promise.resolve(
        doc === ShopProductsDocument
          ? { availablePodProducts: [product()] }
          : { podsForProduct: [] },
      ),
    );
    renderWithProviders(<ShopScreen />);
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    await act(async () => {
      fireEvent.press(screen.getByTestId('shop-product-add-p1'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('shop-quick-add-notice')).toHaveTextContent(
        'No pod stocks this product right now.',
        // The card's leading icon glyph is part of its text content.
        { exact: false },
      ),
    );
    expect(useCartStore.getState().lines).toHaveLength(0);
  });

  it('turns the card into the quantity pill once added, and steps the cart line from it', async () => {
    mockRequest.mockImplementation((doc: unknown) =>
      Promise.resolve(
        doc === ShopProductsDocument
          ? { availablePodProducts: [product()] }
          : {
              podsForProduct: [
                {
                  pod_id: 'pod-1',
                  pod_title: 'Pod One',
                  club_slug: 'club',
                  product_name: 'Alpha Tee',
                  unit_cost: 100,
                  available_count: 2,
                  free_delivery_above: null,
                  image_url: '',
                },
              ],
            },
      ),
    );
    renderWithProviders(<ShopScreen />);
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    await act(async () => {
      fireEvent.press(screen.getByTestId('shop-product-add-p1'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('shop-product-cart-p1-count')).toHaveTextContent('1'),
    );
    expect(screen.getByTestId('shop-product-notice-p1')).toHaveTextContent('Item added');
    expect(screen.queryByTestId('shop-product-add-p1')).toBeNull();

    // + steps the same line, and stops at the pod's stock (2).
    fireEvent.press(screen.getByTestId('shop-product-cart-p1-increase'));
    expect(useCartStore.getState().lines[0]?.quantity).toBe(2);
    expect(screen.getByTestId('shop-product-cart-p1-increase').props['aria-disabled']).toBe(true);

    // Down to one, then the bin takes the line out and the "+" is back.
    fireEvent.press(screen.getByTestId('shop-product-cart-p1-decrease'));
    fireEvent.press(screen.getByTestId('shop-product-cart-p1-decrease'));
    expect(useCartStore.getState().lines).toHaveLength(0);
    expect(screen.getByTestId('shop-product-add-p1')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-product-notice-p1')).toHaveTextContent('Item removed');
    // Only the first add looked a pod up.
    const lookups = mockRequest.mock.calls.filter(([doc]) => doc === PodsForProductDocument);
    expect(lookups).toHaveLength(1);
  });

  it('hides the super-category rail when no categories exist and covers image fallbacks', async () => {
    mockCategories = [];
    mockRequest.mockResolvedValue({
      availablePodProducts: [
        product({ id: 'p3', product_name: 'Bare', image_url: '', images: [] }),
      ],
    });
    renderWithProviders(<ShopScreen />);
    await waitFor(() => expect(screen.getByTestId('shop-product-p3')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('shop-filter-toggle'));
    expect(screen.queryByTestId('shop-super-all')).toBeNull();
  });

  it('shows no header cart even with items in the cart — the cart is a bottom-bar tab', async () => {
    useCartStore.setState({
      lines: [
        {
          pod_id: 'p1',
          pod_title: 'Sunset Jam',
          club_slug: 'club-one',
          product_id: 'p1',
          variant_id: '',
          variant_label: '',
          product_name: 'Alpha Tee',
          image_url: '',
          unit_cost: 100,
          quantity: 2,
          max_quantity: 5,
        },
      ],
      hydrated: true,
    });
    mockRequest.mockResolvedValue({ availablePodProducts: [product()] });
    renderWithProviders(<ShopScreen />);
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    expect(screen.getByTestId('shop-screen-title')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-cart')).toBeNull();
    expect(screen.queryByTestId('header-cart-count')).toBeNull();
  });

  it('shows no cart entry point on the shop while the cart is empty', async () => {
    mockRequest.mockResolvedValue({ availablePodProducts: [product()] });
    renderWithProviders(<ShopScreen />);
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    expect(screen.queryByTestId('header-cart')).toBeNull();
  });
});
