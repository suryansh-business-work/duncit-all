import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { partnerPortalUrl } from '@duncit/onboarding';

import { BrandShippingMode, EcommBrandStatus } from '@/generated/graphql/graphql';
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
    expect(screen.getByTestId('brand-completion')).toHaveTextContent(/Pets, Toys/);
    expect(screen.getByTestId('brand-completion')).toHaveTextContent(/Looks good/);
    expect(screen.getByTestId('brand-details-products')).toBeTruthy();
  });

  it('opens setup, products, settings and the connect step in the Partner app, and warehouses here', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    mockRequest.mockResolvedValue({ myEcommBrand: BRAND });
    renderWithProviders(<BrandDetailsScreen />);
    fireEvent.press(await screen.findByTestId('brand-details-setup'));
    expect(open).toHaveBeenCalledWith(partnerPortalUrl('/ecomm-brand/b1/edit'));
    fireEvent.press(screen.getByTestId('brand-details-products'));
    expect(open).toHaveBeenCalledWith(partnerPortalUrl('/ecomm-brand/b1/products'));
    fireEvent.press(screen.getByTestId('brand-details-settings'));
    expect(open).toHaveBeenCalledWith(partnerPortalUrl('/ecomm-brand/b1/settings'));
    fireEvent.press(screen.getByTestId('brand-details-connect'));
    expect(open).toHaveBeenCalledWith(partnerPortalUrl('/ecomm-brand/b1/edit?step=integration'));
    fireEvent.press(screen.getByTestId('brand-details-warehouses'));
    expect(mockNavigate).toHaveBeenCalledWith('BrandWarehouses');
    open.mockRestore();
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
    expect(screen.getByTestId('brand-completion')).not.toHaveTextContent(/Looks good/);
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
