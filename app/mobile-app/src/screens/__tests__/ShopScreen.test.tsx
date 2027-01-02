import { Dimensions, StyleSheet } from 'react-native';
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
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    canGoBack: () => true,
    goBack: mockGoBack,
    navigate: mockNavigate,
    addListener: () => () => undefined,
  }),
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
  mockGoBack.mockClear();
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

/** Lets the debounced search settle. */
const settle = () =>
  act(() => {
    jest.advanceTimersByTime(400);
  });

const beta = () =>
  product({
    id: 'p2',
    product_name: 'Beta Mug',
    brand_name: 'Rival',
    category_id: 'cat2',
    super_category_id: 'sup2',
    unit_cost: 60,
  });

async function renderShop(products: ShopProduct[]) {
  mockRequest.mockResolvedValue({ availablePodProducts: products });
  renderWithProviders(<ShopScreen />);
  await waitFor(() =>
    expect(screen.getByTestId(`shop-product-${products[0]!.id}`)).toBeOnTheScreen(),
  );
}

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
  it.each([
    [390, '50%'],
    [700, '33.33%'],
  ])('lays a %i-wide window out with cells %s wide', async (width, cellWidth) => {
    const size = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 });
    await renderShop([product()]);
    const grid = screen.getByTestId('shop-product-grid');
    const [cell] = grid.findAll((node) => typeof node.type === 'string' && node !== grid);
    expect(StyleSheet.flatten(cell!.props.style).width).toBe(cellWidth);
    size.mockRestore();
  });

  it('shows the grid with its count, price and ratings, and opens a product', async () => {
    mockRequest.mockResolvedValue({
      availablePodProducts: [
        product({ review_summary: { average_rating: 4.6, total: 128 } }), // p1 has a rating
        product({
          id: 'p2',
          product_name: 'Beta Mug',
          brand_name: '',
          image_url: '',
          images: ['http://x/b.jpg'], // image_url fallback → images[0]
          unit_cost: 60.5,
        }), // p2 has no rating (default summary total 0)
      ],
    });
    renderWithProviders(<ShopScreen />);
    expect(screen.getByTestId('shop-loading')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('shop-product-p1')).toBeOnTheScreen());
    expect(screen.getByTestId('shop-count')).toHaveTextContent('2 products');
    expect(screen.getByTestId('shop-product-price-p1')).toHaveTextContent('₹100');
    expect(screen.getByTestId('shop-product-price-p2')).toHaveTextContent('₹60.50');
    expect(screen.getByTestId('shop-product-rating-p1')).toBeOnTheScreen();
    expect(screen.queryByTestId('shop-product-rating-p2')).toBeNull();
    expect(screen.queryByTestId('shop-soon-banner')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-product-p1'));
    expect(mockNavigate).toHaveBeenCalledWith('ProductDetail', { productId: 'p1' });
  });

  it('opens My Orders from the shop’s header', async () => {
    await renderShop([product()]);
    fireEvent.press(screen.getByLabelText('My Orders'));
    expect(mockNavigate).toHaveBeenCalledWith('OrdersHistory');
  });

  it('is view only with "Coming soon" until shop ordering opens', async () => {
    mockOrdering.open = false;
    try {
      await renderShop([product()]);
      expect(screen.getByTestId('shop-soon-banner')).toHaveTextContent(
        'Coming soon. Ordering opens soon. You can look around for now.',
        { exact: false },
      );
      expect(screen.getByTestId('shop-product-soon-p1')).toHaveTextContent('Coming soon');
      expect(screen.queryByTestId('shop-product-add-p1')).toBeNull();
    } finally {
      mockOrdering.open = true;
    }
  });

  it('narrows from the category slider, and a search drops the tabs and slider', async () => {
    await renderShop([product(), beta()]);

    fireEvent.press(screen.getByTestId('shop-super-sup1'));
    expect(screen.queryByTestId('shop-product-p2')).toBeNull();
    expect(screen.getByTestId('shop-count')).toHaveTextContent('1 product');
    // A super category alone is shown by the slider itself, not as a chip.
    expect(screen.queryByTestId('shop-applied')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-super-all'));

    // Debounced search: the count names results at once, the list filters after the pause.
    fireEvent.changeText(screen.getByTestId('shop-search-input'), 'acme');
    expect(screen.getByTestId('shop-count')).toHaveTextContent('2 results');
    expect(screen.queryByTestId('shop-tab-rent')).toBeNull();
    expect(screen.queryByTestId('shop-category-pills')).toBeNull();
    settle();
    expect(screen.getByTestId('shop-count')).toHaveTextContent('1 result');
    expect(screen.queryByTestId('shop-product-p2')).toBeNull();

    // A term matching nothing shows the empty state.
    fireEvent.changeText(screen.getByTestId('shop-search-input'), 'zzz');
    settle();
    expect(screen.getByTestId('shop-empty')).toBeOnTheScreen();

    // The X clears the search and the browsing chrome comes back.
    fireEvent.press(screen.getByTestId('shop-search-clear'));
    settle();
    expect(screen.getByTestId('shop-tab-rent')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-category-pills')).toBeOnTheScreen();
    expect(screen.queryByTestId('shop-search-clear')).toBeNull();
  });

  it('sorts from the bottom sheet and names the picked order on the button', async () => {
    await renderShop([product(), beta()]);
    expect(screen.queryByTestId('shop-sort-PRICE_ASC')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-sort-open'));
    expect(screen.getByTestId('shop-sort-NAME').props['aria-checked']).toBe(true);
    fireEvent.press(screen.getByTestId('shop-sort-PRICE_ASC'));

    expect(screen.queryByTestId('shop-sort-PRICE_ASC')).toBeNull();
    expect(screen.getByText('Price: low')).toBeOnTheScreen();
    const cards = screen.getAllByTestId(/^shop-product-name-/).map((node) => node.props.testID);
    expect(cards).toEqual(['shop-product-name-p2', 'shop-product-name-p1']);
  });

  it('filters from the full screen, lists what is applied and clears it', async () => {
    await renderShop([
      product({ review_summary: { average_rating: 4.5, total: 3 } }),
      beta(),
      product({ id: 'p3', product_name: 'Gone', pod_available_count: 0 }),
    ]);
    fireEvent.press(screen.getByTestId('shop-filter-toggle'));

    // Sub-category waits for a category.
    fireEvent.press(screen.getByTestId('shop-filter-rail-sub'));
    expect(screen.getByTestId('shop-filter-pick-category')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('shop-filter-rail-category'));
    fireEvent.press(screen.getByTestId('shop-filter-super-sup1'));
    expect(screen.getByTestId('shop-filter-dot-category')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('shop-filter-rail-sub'));
    fireEvent.press(screen.getByTestId('shop-cat-cat1'));
    fireEvent.press(screen.getByTestId('shop-sub-sub1'));
    // A product tagged at the category matches its sub-categories; the other super does not.
    expect(screen.getByTestId('shop-filter-apply')).toHaveTextContent('Show 1 product');
    fireEvent.press(screen.getByTestId('shop-sub-all'));

    fireEvent.press(screen.getByTestId('shop-filter-rail-rating'));
    fireEvent.press(screen.getByTestId('shop-rating-4'));
    fireEvent.press(screen.getByTestId('shop-filter-rail-availability'));
    fireEvent.press(screen.getByTestId('shop-stock-all'));
    expect(screen.getByTestId('shop-filter-dot-sub')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-filter-dot-rating')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-filter-dot-availability')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-filter-apply')).toHaveTextContent('Show 1 product');
    fireEvent.press(screen.getByTestId('shop-filter-apply'));
    expect(screen.queryByTestId('shop-filters')).toBeNull();

    expect(screen.getByTestId('shop-filter-count')).toHaveTextContent('3');
    expect(screen.getByTestId('shop-applied-category')).toHaveTextContent(/Lifestyle/);
    expect(screen.getByTestId('shop-applied-sub')).toHaveTextContent(/Apparel/);
    expect(screen.getByTestId('shop-applied-rating')).toHaveTextContent(/4★ and up/);
    expect(screen.getByTestId('shop-applied-stock')).toHaveTextContent(/Include out of stock/);

    // Each chip takes only its own filter off.
    fireEvent.press(screen.getByTestId('shop-applied-rating'));
    expect(screen.queryByTestId('shop-applied-rating')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-applied-stock'));
    expect(screen.queryByTestId('shop-applied-stock')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-applied-sub'));
    expect(screen.queryByTestId('shop-applied')).toBeNull();

    // Back on the full screen: Clear all empties it, and the X closes it.
    fireEvent.press(screen.getByTestId('shop-filter-toggle'));
    fireEvent.press(screen.getByTestId('shop-filter-rail-rating'));
    fireEvent.press(screen.getByTestId('shop-rating-3'));
    fireEvent.press(screen.getByTestId('shop-filter-clear'));
    expect(screen.getByTestId('shop-filter-apply')).toHaveTextContent('Show 2 products');
    fireEvent.press(screen.getByTestId('shop-filter-close'));
    expect(screen.queryByTestId('shop-filters')).toBeNull();
    expect(screen.queryByTestId('shop-filter-count')).toBeNull();
  });

  it('clears the applied chips at once, and the category chip takes the super off', async () => {
    await renderShop([product(), beta()]);
    const addRating = () => {
      fireEvent.press(screen.getByTestId('shop-filter-toggle'));
      fireEvent.press(screen.getByTestId('shop-filter-rail-category'));
      fireEvent.press(screen.getByTestId('shop-filter-super-sup1'));
      fireEvent.press(screen.getByTestId('shop-filter-rail-availability'));
      fireEvent.press(screen.getByTestId('shop-stock-all'));
      fireEvent.press(screen.getByTestId('shop-filter-apply'));
    };
    addRating();
    fireEvent.press(screen.getByTestId('shop-applied-category'));
    expect(screen.getByTestId('shop-product-p2')).toBeOnTheScreen();
    addRating();
    fireEvent.press(screen.getByTestId('shop-applied-clear'));
    expect(screen.queryByTestId('shop-applied')).toBeNull();
    expect(screen.getByTestId('shop-count')).toHaveTextContent('2 products');

    // While searching the chips row shows only when something is applied.
    fireEvent.changeText(screen.getByTestId('shop-search-input'), 'a');
    settle();
    expect(screen.queryByTestId('shop-applied')).toBeNull();
  });

  it('switches to Pod Rent, which has no search', async () => {
    await renderShop([product()]);
    mockRequest.mockResolvedValue({ rentablePods: [] });
    await act(async () => {
      fireEvent.press(screen.getByTestId('shop-tab-rent'));
    });
    await waitFor(() => expect(screen.getByTestId('shop-rent-empty')).toBeOnTheScreen());
    expect(screen.queryByTestId('shop-search')).toBeNull();
    expect(screen.queryByTestId('shop-tools')).toBeNull();
    fireEvent.press(screen.getByTestId('shop-tab-shop'));
    expect(screen.getByTestId('shop-search')).toBeOnTheScreen();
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

  it('hides the category slider when no categories exist and covers image fallbacks', async () => {
    mockCategories = [];
    await renderShop([product({ id: 'p3', product_name: 'Bare', image_url: '', images: [] })]);
    expect(screen.queryByTestId('shop-category-pills')).toBeNull();
  });

  it('has its own header: back, title, and a cart with its count', async () => {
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
    await renderShop([product()]);
    expect(screen.getByTestId('shop-screen-title')).toHaveTextContent('Pod Shop');
    expect(screen.getByTestId('shop-header-cart').props['aria-label']).toBe('Open cart, 2 items');
    expect(screen.getByTestId('shop-header-cart-count')).toHaveTextContent('2');
    fireEvent.press(screen.getByTestId('shop-header-cart'));
    expect(mockNavigate).toHaveBeenCalledWith('Home', { screen: 'Cart' });
    fireEvent.press(screen.getByTestId('shop-screen-back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('badges no count on an empty cart', async () => {
    await renderShop([product()]);
    expect(screen.queryByTestId('shop-header-cart-count')).toBeNull();
  });
});
