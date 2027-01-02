import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { BrandShippingMode, EcommBrandStatus } from '@/generated/graphql/graphql';
import { BrandAnalyticsDocument, BrandChangeLogsDocument } from '@/graphql/brand-console';
import { MyBrandDetailsDocument } from '@/graphql/brand-list';
import { BrandDetailsScreen } from '@/screens/BrandDetailsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: { id: 'b1' } }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const BRAND = {
  id: 'b1',
  brand_no: 'BR-1',
  brand_name: 'Paws',
  logo_url: 'https://cdn.example.com/paws.png',
  tagline: 'Pet things',
  product_categories: ['Pets', 'Toys'],
  status: EcommBrandStatus.Approved,
  is_active: true,
  live: false,
  shipping_mode: BrandShippingMode.OwnShiprocket,
  updated_at: '2026-11-01T00:00:00.000Z',
  completion: { percent: 90 },
  contact_email: 'hi@paws.in',
  reviewer_notes: 'Looks good',
  submitted_at: '2026-10-01T00:00:00.000Z',
  approved_at: '2026-10-05T00:00:00.000Z',
  live_since: null,
  integrations: {
    shiprocket: { connected: false },
    razorpay: { connected: true, identifier: 'rzp_live_9' },
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockReset();
});

describe('BrandDetailsScreen', () => {
  it('shows the brand, where it stands on going live, and its facts', async () => {
    mockRequest.mockResolvedValue({ myEcommBrand: BRAND });
    renderWithProviders(<BrandDetailsScreen />);
    expect(await screen.findByTestId('brand-details-header')).toHaveTextContent(/Paws/);
    expect(mockRequest).toHaveBeenCalledWith(MyBrandDetailsDocument, { id: 'b1' }, { auth: true });
    expect(screen.getByTestId('brand-details-header')).toHaveTextContent(/BR-1/);
    expect(screen.getByTestId('brand-go-live')).toHaveTextContent(/rzp_live_9/);
    expect(screen.getByTestId('brand-completion')).toHaveTextContent(/90%/);
    expect(screen.getByTestId('brand-facts')).toHaveTextContent(/Pets, Toys/);
    expect(screen.getByTestId('brand-facts')).toHaveTextContent(/Looks good/);
    expect(screen.getByTestId('brand-details-products')).toBeTruthy();
  });

  it('lists the doors as products, pickup addresses, setup, then brand settings', async () => {
    mockRequest.mockResolvedValue({ myEcommBrand: BRAND });
    renderWithProviders(<BrandDetailsScreen />);
    await screen.findByTestId('brand-details-setup');
    const doors = screen.getAllByTestId(/^brand-details-(products|warehouses|setup|settings)$/);
    expect(doors.map((door) => door.props.testID)).toEqual([
      'brand-details-products',
      'brand-details-warehouses',
      'brand-details-setup',
      'brand-details-settings',
    ]);
  });

  it('opens setup, products, warehouses and the connect step', async () => {
    mockRequest.mockResolvedValue({ myEcommBrand: BRAND });
    renderWithProviders(<BrandDetailsScreen />);
    fireEvent.press(await screen.findByTestId('brand-details-setup'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWizard', { id: 'b1' });
    fireEvent.press(screen.getByTestId('brand-details-products'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandProducts', { brandId: 'b1' });
    fireEvent.press(screen.getByTestId('brand-details-connect'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWizard', { id: 'b1', step: 'integration' });
    fireEvent.press(screen.getByTestId('brand-details-warehouses'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWarehouses', { brandId: 'b1' });
    mockNavigate.mockClear();
    fireEvent.press(screen.getByTestId('brand-details-settings'));
    expect(mockNavigate).toHaveBeenCalledWith('BrandWarehouses', { brandId: 'b1' });
  });

  it('hides products and the connect step on a ready brand still in setup', async () => {
    const ready = {
      ...BRAND,
      status: EcommBrandStatus.Draft,
      live: true,
      logo_url: '',
      tagline: '',
      brand_no: null,
      reviewer_notes: '',
      shipping_mode: BrandShippingMode.DuncitCourier,
      live_since: '2026-10-06T00:00:00.000Z',
      completion: null,
      product_categories: null,
      contact_email: '',
    };
    mockRequest.mockResolvedValue({ myEcommBrand: ready });
    renderWithProviders(<BrandDetailsScreen />);
    expect(await screen.findByTestId('brand-go-live-status')).toBeTruthy();
    expect(screen.queryByTestId('brand-details-products')).toBeNull();
    expect(screen.queryByTestId('brand-details-connect')).toBeNull();
    expect(screen.getByTestId('brand-facts')).not.toHaveTextContent(/Looks good/);
    // No logo: the avatar is the name's first letter.
    expect(screen.getByTestId('brand-details-header')).toHaveTextContent(/^PPaws/);
    expect(screen.getByTestId('brand-completion')).toHaveTextContent(/0%/);
  });

  it.each([
    ['approved but not connected', BRAND, /Not live yet/],
    ['live', { ...BRAND, live: true }, /Your brand is live/],
    [
      'connected and waiting for approval',
      {
        ...BRAND,
        status: EcommBrandStatus.Submitted,
        integrations: {
          shiprocket: { connected: true },
          razorpay: { connected: true, identifier: 'rzp' },
        },
      },
      /goes live as soon as it is approved/,
    ],
    [
      'in setup with nothing connected',
      {
        ...BRAND,
        status: EcommBrandStatus.Draft,
        integrations: {
          shiprocket: { connected: false },
          razorpay: { connected: false, identifier: '' },
        },
      },
      /only once both/,
    ],
  ])('says where a brand %s stands on going live', async (_case, brand, words) => {
    mockRequest.mockResolvedValue({ myEcommBrand: brand });
    renderWithProviders(<BrandDetailsScreen />);
    expect(await screen.findByTestId('brand-go-live-status')).toHaveTextContent(words);
  });

  it('says when the brand is not the partner’s', async () => {
    mockRequest.mockResolvedValueOnce({ myEcommBrand: null });
    renderWithProviders(<BrandDetailsScreen />);
    expect(await screen.findByTestId('brand-details-empty')).toBeTruthy();
  });

  it('fails with a Retry that loads again', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Server down'));
    renderWithProviders(<BrandDetailsScreen />);
    expect(await screen.findByTestId('brand-details-error')).toHaveTextContent(/Server down/);
    mockRequest.mockResolvedValueOnce({ myEcommBrand: BRAND });
    fireEvent.press(screen.getByTestId('brand-details-retry'));
    expect(await screen.findByTestId('brand-details-header')).toBeTruthy();
  });
});

describe('its sales and its activity log', () => {
  const ANALYTICS = {
    days: 30,
    since: '2026-11-28T00:00:00.000Z',
    orders: 12,
    units_sold: 15,
    gross_revenue: 150000,
    net_earnings: 120000,
    average_order_value: 12500,
    product_views: 900,
    product_clicks: 80,
    total_products: 5,
    live_products: 2,
    trend: [
      { date: '2026-12-26', orders: 4, gross_revenue: 50000 },
      { date: '2026-12-27', orders: 8, gross_revenue: 100000 },
    ],
    top_products: [
      { product_id: 'p1', name: 'Collar', units_sold: 9, gross_revenue: 90000, net_earnings: 7200 },
      { product_id: 'p2', name: 'Leash', units_sold: 6, gross_revenue: 60000, net_earnings: 4800 },
    ],
  };
  const LOG = {
    id: 'l1',
    field: 'tagline',
    field_label: 'Tagline',
    old_value: '',
    new_value: 'Pet things',
    action: 'UPDATE',
    actor_type: 'OWNER',
    actor_name: 'Asha',
    source: 'NATIVE',
    created_at: '2026-12-01T10:00:00.000Z',
  };
  type Vars = Record<string, unknown>;
  const answer = (doc: unknown, reply: (vars: Vars) => unknown) =>
    mockRequest.mockImplementation((sent: unknown, vars: Vars) =>
      Promise.resolve().then(() => (sent === doc ? reply(vars) : { myEcommBrand: BRAND })),
    );
  const sentTo = (doc: unknown) =>
    mockRequest.mock.calls.filter(([sent]) => sent === doc).map(([, vars]) => vars);
  const openTab = async (tab: string) =>
    fireEvent.press(await screen.findByTestId(`brand-details-tab-${tab}`));

  it('shows the last 30 days, then the window picked', async () => {
    answer(BrandAnalyticsDocument, ({ days }) => ({
      brandAnalytics:
        days === 7 ? { ...ANALYTICS, days: 7, orders: 0, trend: [], top_products: [] } : ANALYTICS,
    }));
    renderWithProviders(<BrandDetailsScreen />);
    await openTab('analytics');
    expect(screen.queryByTestId('brand-go-live')).toBeNull();
    expect(await screen.findByTestId('brand-analytics-tile-gross')).toHaveTextContent(/₹1,50,000/);
    expect(screen.getByTestId('brand-analytics-tile-live')).toHaveTextContent(/2 of 5/);
    expect(screen.getByTestId('brand-analytics-trend').props['aria-label']).toMatch(
      /last 30 days: 12 in total, at most 8/,
    );
    expect(screen.getByTestId('brand-analytics-top')).toHaveTextContent(
      /CollarUnits sold: 9 · Gross sales: ₹90,000 · Net earnings: ₹7,200/,
    );
    expect(screen.queryByTestId('brand-analytics-none')).toBeNull();
    fireEvent.press(screen.getByTestId('brand-analytics-window-7'));
    expect(await screen.findByTestId('brand-analytics-none')).toHaveTextContent(/last 7 days/);
    expect(screen.getByTestId('brand-analytics-top')).toHaveTextContent(/No products sold/);
    expect(sentTo(BrandAnalyticsDocument)).toEqual([
      { brandId: 'b1', days: 30 },
      { brandId: 'b1', days: 7 },
    ]);
  });

  it('retries sales that would not load, and keeps the last figures when a window fails', async () => {
    let reads = 0;
    answer(BrandAnalyticsDocument, ({ days }) => {
      reads += 1;
      if (reads === 1 || days === 90) throw new Error('Server down');
      return { brandAnalytics: ANALYTICS };
    });
    renderWithProviders(<BrandDetailsScreen />);
    await openTab('analytics');
    expect(await screen.findByTestId('brand-analytics-error')).toHaveTextContent(/Server down/);
    fireEvent.press(screen.getByTestId('brand-analytics-retry'));
    expect(await screen.findByTestId('brand-analytics-tile-orders')).toHaveTextContent(/12/);
    fireEvent.press(screen.getByTestId('brand-analytics-window-90'));
    expect(await screen.findByTestId('brand-analytics-stale')).toHaveTextContent('Server down');
    expect(screen.getByTestId('brand-analytics-tile-orders')).toBeTruthy();
  });

  it('lists every change with who made it, page by page and by search', async () => {
    answer(BrandChangeLogsDocument, () => ({
      entityChangeLogsTable: { total: 45, page_size: 20, rows: [LOG] },
    }));
    renderWithProviders(<BrandDetailsScreen />);
    await openTab('logs');
    const row = await screen.findByTestId('brand-log-l1');
    expect(row).toHaveTextContent(/TaglineUpdatedOld value: —New value: Pet things/);
    expect(row).toHaveTextContent(/Asha · Owner · App/);
    fireEvent.press(screen.getByTestId('brand-logs-pager-next'));
    await waitFor(() => expect(sentTo(BrandChangeLogsDocument)).toHaveLength(2));
    fireEvent.changeText(screen.getByTestId('brand-logs-search'), 'tag');
    await waitFor(() => expect(sentTo(BrandChangeLogsDocument)).toHaveLength(3));
    expect(sentTo(BrandChangeLogsDocument).map((vars) => vars.query)).toMatchObject([
      { page: 1, sort_by: 'created_at' },
      { page: 2 },
      { page: 1, search: 'tag' },
    ]);
    expect(sentTo(BrandChangeLogsDocument)[0].entityId).toBe('b1');
  });

  it('says when nothing was changed yet, or the log would not load', async () => {
    let reads = 0;
    answer(BrandChangeLogsDocument, () => {
      reads += 1;
      if (reads === 1) throw new Error('Server down');
      return { entityChangeLogsTable: { total: 0, page_size: 20, rows: [] } };
    });
    renderWithProviders(<BrandDetailsScreen />);
    await openTab('logs');
    expect(await screen.findByTestId('brand-logs-error')).toHaveTextContent(/Server down/);
    fireEvent.press(screen.getByTestId('brand-logs-retry'));
    expect(await screen.findByTestId('brand-logs-empty')).toHaveTextContent(/No changes recorded/);
  });
});
