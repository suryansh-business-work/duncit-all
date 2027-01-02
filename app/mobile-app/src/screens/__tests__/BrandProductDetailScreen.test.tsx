import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { PRODUCT } from '@/components/brand-products/__mocks__/brandProduct';
import {
  BrandProductAnalyticsDocument,
  BrandProductReviewsDocument,
  BrandProductsDocument,
  ReplyToProductReviewDocument,
  UpdateProductSettingsDocument,
} from '@/graphql/brand-products';
import { BrandProductDetailScreen } from '@/screens/BrandProductDetailScreen';
import { BrandProductSettingsScreen } from '@/screens/BrandProductSettingsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
  useRoute: () => ({ params: { brandId: 'b1', productId: 'p1' } }),
  useFocusEffect: (run: () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react');
    mockFocus = run;
    useEffect(run, [run]);
  },
}));

const mockRequest = graphqlRequest as jest.Mock;
type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
let handlers: Map<unknown, Handler>;
let product: Record<string, unknown>;
let reviews: Record<string, unknown>[];
const calls = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const fail = (message: string) => () => {
  throw new Error(message);
};
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (name: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(`field-${name}`), text);

const ANALYTICS = {
  currency_symbol: '₹',
  total_views: 120,
  total_clicks: 30,
  orders: 4,
  units_sold: 6,
  gross_revenue: 2994,
  total_earning: 2545,
  linked_pods: 2,
  variants: [
    { variant_id: 'v1', variant_label: 'M', units_sold: 6, orders: 4, clicks: 30, views: 120 },
    { variant_id: '', variant_label: 'Other', units_sold: 0, orders: 0, clicks: 0, views: 0 },
  ],
  locations: [{ location: 'Pune', units_sold: 6 }],
};
const REVIEW = {
  id: 'r1',
  user_name: 'Ravi',
  rating: 4,
  comment: 'Fits well',
  images: ['https://cdn.example.com/r.png'],
  up_votes: 3,
  down_votes: 1,
  seller_reply: null as string | null,
};

beforeEach(() => {
  jest.clearAllMocks();
  product = PRODUCT;
  reviews = [REVIEW, { ...REVIEW, id: 'r2', comment: '', images: [], seller_reply: 'Thank you' }];
  handlers = new Map<unknown, Handler>([
    [BrandProductsDocument, () => ({ myProductListings: [product] })],
    [BrandProductAnalyticsDocument, () => ({ myProductAnalytics: ANALYTICS })],
    [
      BrandProductReviewsDocument,
      () => ({
        productReviews: reviews,
        productReviewSummary: { total: reviews.length, average_rating: 4.2 },
      }),
    ],
  ]);
  mockRequest.mockImplementation((doc: unknown, vars: Vars) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars))
      : Promise.reject(new Error('unexpected operation'));
  });
});

describe('BrandProductDetailScreen', () => {
  it('shows what is on file, how it is doing and where it sold', async () => {
    renderWithProviders(<BrandProductDetailScreen />);
    const facts = await screen.findByTestId('product-facts');
    expect(facts).toHaveTextContent(/Cotton collar/);
    expect(facts).toHaveTextContent(/Pets › Supplies › Dogs/);
    expect(facts).toHaveTextContent(/Delivery: ShipRocket · Commission: 15%/);
    expect(facts).toHaveTextContent(/₹499 · 7 in stock · Size M/);
    // The variant has no parcel of its own: it ships in the product's.
    expect(screen.getByTestId('product-variant-0')).toHaveTextContent(/20 × 10 × 5 cm · 0\.4 kg/);
    expect(screen.queryByTestId('product-review-notes')).toBeNull();
    expect(screen.queryByTestId('product-analytics')).toBeNull();
    press('product-insight-analytics');
    await waitFor(() =>
      expect(screen.getByTestId('product-analytics')).toHaveTextContent(/₹2,994/),
    );
    expect(screen.getByTestId('product-analytics')).toHaveTextContent(/Sold: 6 · Orders: 4/);
    expect(screen.getByTestId('product-analytics')).toHaveTextContent(/Pune: 6 sold/);
    // The sheet's title names it, so the card inside repeats no heading.
    expect(within(screen.getByTestId('product-analytics')).queryByText('Analytics')).toBeNull();
    fireEvent.press(screen.getByTestId('product-insight-sheet-close'));
    expect(screen.queryByTestId('product-analytics')).toBeNull();
    const edit = screen.getByTestId('product-detail-edit');
    expect(edit).toHaveProp('aria-label', 'shell.common.edit');
    expect(screen.UNSAFE_getByProps({ name: 'edit' })).toBeTruthy();
    press('product-detail-edit');
    expect(mockNavigate).toHaveBeenCalledWith('BrandProductEditor', {
      brandId: 'b1',
      productId: 'p1',
    });
  });

  it('reads a bare listing without inventing anything, and shows the reviewer’s notes', async () => {
    product = {
      ...PRODUCT,
      description: null,
      commission_pct: null,
      listing_review_notes: 'Add a size chart',
      categories: [
        {
          ...PRODUCT.categories[0],
          super_category_name: '',
          category_name: '',
          sub_category_name: '',
        },
      ],
      variants: [
        {
          option_label: '',
          sku: '',
          description: '',
          unit_cost: null,
          inventory_count: null,
          size_label: '',
          images: null,
        },
      ],
    };
    handlers.set(BrandProductAnalyticsDocument, () => ({
      myProductAnalytics: { ...ANALYTICS, variants: [], locations: [] },
    }));
    renderWithProviders(<BrandProductDetailScreen />);
    expect(await screen.findByTestId('product-review-notes')).toHaveTextContent(/size chart/);
    expect(screen.getByTestId('product-variant-0')).toHaveTextContent(/Variant 1/);
    expect(screen.getByTestId('product-variant-0')).toHaveTextContent(/₹0 · 0 in stock/);
    expect(screen.getByTestId('product-facts')).toHaveTextContent(/Category/);
    press('product-insight-analytics');
    await waitFor(() => expect(screen.getByTestId('product-analytics')).toHaveTextContent(/120/));
    expect(screen.queryByText('By variant')).toBeNull();
    expect(screen.queryByText('Purchase locations')).toBeNull();
    screen.unmount();
    product = { ...PRODUCT, categories: null, variants: null };
    renderWithProviders(<BrandProductDetailScreen />);
    expect(await screen.findByText('Variants (0)')).toBeTruthy();
  });

  it('answers a review, changes an answer, and says when it could not', async () => {
    handlers.set(ReplyToProductReviewDocument, ({ reply }) => {
      reviews = [{ ...REVIEW, seller_reply: reply }];
      return { replyToProductReview: { id: 'r1' } };
    });
    renderWithProviders(<BrandProductDetailScreen />);
    await screen.findByTestId('product-facts');
    press('product-insight-reviews');
    expect(await screen.findByTestId('product-reviews-summary')).toHaveTextContent(
      '4.2 · 2 reviews',
    );
    expect(screen.getByTestId('product-review-r1')).toHaveTextContent(/Fits well/);
    const sheetBody = within(screen.getByTestId('product-reviews'));
    expect(sheetBody.queryByText('Ratings & reviews')).toBeNull();
    expect(screen.getByTestId('product-review-r1-send')).toBeDisabled();
    expect(screen.getByTestId('product-review-r2-send')).toHaveTextContent('Update');
    type('product-review-r1-reply', '  Glad it fits ');
    press('product-review-r1-send');
    await waitFor(() =>
      expect(screen.getByTestId('product-review-r1-send')).toHaveTextContent('Update'),
    );
    expect(calls(ReplyToProductReviewDocument)[0][1]).toEqual({ id: 'r1', reply: 'Glad it fits' });
    handlers.set(ReplyToProductReviewDocument, fail('Too long'));
    press('product-review-r1-send');
    expect(await screen.findByTestId('product-reviews-reply-error')).toHaveTextContent('Too long');
  });

  it('retries its numbers and its reviews on their own', async () => {
    const [numbers, words] = [BrandProductAnalyticsDocument, BrandProductReviewsDocument].map(
      (doc) => handlers.get(doc)!,
    );
    handlers.set(BrandProductAnalyticsDocument, fail('No numbers'));
    handlers.set(BrandProductReviewsDocument, fail('No reviews service'));
    renderWithProviders(<BrandProductDetailScreen />);
    await screen.findByTestId('product-facts');
    press('product-insight-analytics');
    expect(await screen.findByTestId('product-analytics-body-error')).toHaveTextContent(
      /No numbers/,
    );
    handlers.set(BrandProductAnalyticsDocument, numbers!);
    press('product-analytics-body-retry');
    await waitFor(() => expect(screen.getByTestId('product-analytics')).toHaveTextContent(/120/));
    press('product-insight-sheet-close');
    press('product-insight-reviews');
    expect(await screen.findByTestId('product-reviews-body-error')).toBeTruthy();
    reviews = [];
    handlers.set(BrandProductReviewsDocument, words!);
    press('product-reviews-body-retry');
    expect(await screen.findByTestId('product-reviews-body-empty')).toBeTruthy();
    expect(screen.queryByTestId('product-reviews-summary')).toBeNull();
  });

  it('shows an edit made elsewhere once the screen comes back', async () => {
    renderWithProviders(<BrandProductDetailScreen />);
    await screen.findByTestId('product-facts');
    product = { ...PRODUCT, product_name: 'Wool collar' };
    act(() => mockFocus());
    await waitFor(() =>
      expect(screen.getByTestId('product-facts')).toHaveTextContent(/Wool collar/),
    );
  });
});

describe('BrandProductSettingsScreen', () => {
  it('saves the low-stock alert and the return window', async () => {
    let answer = (): void => undefined;
    handlers.set(
      UpdateProductSettingsDocument,
      () =>
        new Promise((resolve) => {
          answer = () => resolve({ updateMyProductSettings: PRODUCT });
        }),
    );
    renderWithProviders(<BrandProductSettingsScreen />);
    expect(await screen.findByTestId('product-settings-available')).toHaveTextContent(
      'Currently 7 units available.',
    );
    expect(screen.getByTestId('brand-product-settings-screen-title')).toHaveTextContent(
      'Cotton collar settings',
    );
    type('low_stock_alert', '3');
    fireEvent(screen.getByTestId('product-settings-notify-switch'), 'valueChange', true);
    type('return_window_days', '10');
    type('country_of_origin', ' China ');
    type('importer_details', 'Acme Imports, Pune');
    type('warranty_terms', '1 year on the motor');
    type('return_shipping', 'The seller pays');
    expect(screen.getByTestId('product-settings-bar')).toBeTruthy();
    press('product-settings-save');
    await waitFor(() => expect(calls(UpdateProductSettingsDocument)).toHaveLength(1));
    expect(screen.getByTestId('product-settings-save')).toBeDisabled();
    await act(async () => answer());
    expect(await screen.findByTestId('product-settings-notice')).toHaveTextContent(
      'Settings saved.',
    );
    expect(calls(UpdateProductSettingsDocument)[0][1]).toEqual({
      id: 'p1',
      low_stock_alert: 3,
      notify_low_stock: true,
      return_window_days: 10,
      country_of_origin: 'China',
      importer_details: 'Acme Imports, Pune',
      warranty_terms: '1 year on the motor',
      return_shipping: 'The seller pays',
    });
  });

  it('starts an older listing on the usual values, and says why a save was refused', async () => {
    product = {
      ...PRODUCT,
      available_count: null,
      inventory_count: 1,
      low_stock_alert: null,
      notify_low_stock: null,
      return_window_days: null,
      country_of_origin: null,
      importer_details: null,
      warranty_terms: null,
      return_shipping: null,
    };
    handlers.set(UpdateProductSettingsDocument, fail('Not yours'));
    renderWithProviders(<BrandProductSettingsScreen />);
    expect(await screen.findByTestId('product-settings-available')).toHaveTextContent(
      'Currently 1 unit available.',
    );
    expect(screen.getByTestId('field-low_stock_alert').props.value).toBe('5');
    expect(screen.getByTestId('field-return_window_days').props.value).toBe('0');
    expect(screen.getByTestId('field-country_of_origin').props.value).toBe('');
    expect(screen.getByTestId('field-importer_details').props.value).toBe('');
    expect(screen.getByTestId('field-warranty_terms').props.value).toBe('');
    expect(screen.getByTestId('field-return_shipping').props.value).toBe('');
    type('return_window_days', '45');
    press('product-settings-save');
    await waitFor(() =>
      expect(screen.getByTestId('product-settings-form')).toHaveTextContent(/30/),
    );
    expect(calls(UpdateProductSettingsDocument)).toHaveLength(0);
    type('return_window_days', '5');
    press('product-settings-save');
    expect(await screen.findByTestId('product-settings-notice')).toHaveTextContent('Not yours');
  });
});
