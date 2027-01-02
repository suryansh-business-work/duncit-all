import { screen } from '@testing-library/react-native';

import { ProductSellerInfo } from '@/components/product-page/ProductSellerInfo';
import { renderWithProviders } from '@/utils/test-utils';

const terms = {
  returnable: true,
  return_window_days: 7,
  ships: true,
  delivery_fee: 40,
  free_delivery_above: null,
  country_of_origin: 'India',
  seller: {
    business_name: 'Acme Goods LLP',
    address: '',
    gstin: '',
    phone: '',
    email: '',
    website: '',
  },
  grievance_officer: null,
};

describe('ProductSellerInfo', () => {
  it('lists only what is on record', () => {
    renderWithProviders(<ProductSellerInfo terms={terms} />);
    expect(screen.getByTestId('product-seller-seller')).toHaveTextContent(/Acme Goods LLP/);
    expect(screen.getByTestId('product-seller-countryOfOrigin')).toHaveTextContent(/India/);
    expect(screen.queryByTestId('product-seller-address')).toBeNull();
    expect(screen.queryByTestId('product-seller-gstin')).toBeNull();
    expect(screen.queryByTestId('product-seller-grievanceOfficer')).toBeNull();
    expect(screen.queryByTestId('product-seller-delivery')).toBeNull();
  });

  it('adds the delivery line where no delivery row sits above it', () => {
    renderWithProviders(<ProductSellerInfo terms={terms} withDelivery />);
    expect(screen.getByTestId('product-seller-delivery')).toHaveTextContent(/40/);
  });

  it('draws the delivery line alone, with no seller heading, when nothing else is on record', () => {
    const deliveryOnly = {
      ...terms,
      seller: null,
      grievance_officer: null,
      country_of_origin: '',
    };
    renderWithProviders(<ProductSellerInfo terms={deliveryOnly} withDelivery />);
    expect(screen.getByTestId('product-seller-delivery')).toHaveTextContent(/40/);
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('draws nothing at all when there is nothing to say', () => {
    const blank = { ships: true, seller: null, grievance_officer: null, country_of_origin: '' };
    renderWithProviders(<ProductSellerInfo terms={blank} withDelivery />);
    expect(screen.queryByTestId('product-seller-info')).toBeNull();
    renderWithProviders(<ProductSellerInfo terms={null} withDelivery />);
    expect(screen.queryByTestId('product-seller-info')).toBeNull();
  });
});
