import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProductSellerInfo from '../ProductSellerInfo';

const terms = {
  returnable: true,
  return_window_days: 7,
  ships: true,
  delivery_fee: 40,
  free_delivery_above: null,
  country_of_origin: 'India',
  seller: { business_name: 'Acme Goods LLP', address: '', gstin: '', phone: '', email: '', website: '' },
  grievance_officer: null,
};

describe('ProductSellerInfo', () => {
  it('lists only what is on record', () => {
    render(<ProductSellerInfo terms={terms} />);
    expect(screen.getByTestId('product-seller-seller')).toHaveTextContent('Acme Goods LLP');
    expect(screen.getByTestId('product-seller-countryOfOrigin')).toHaveTextContent('India');
    expect(screen.queryByTestId('product-seller-address')).not.toBeInTheDocument();
    expect(screen.queryByTestId('product-seller-gstin')).not.toBeInTheDocument();
    expect(screen.queryByTestId('product-seller-grievanceOfficer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('product-seller-delivery')).not.toBeInTheDocument();
  });

  it('adds the delivery line where no delivery row sits above it', () => {
    render(<ProductSellerInfo terms={terms} withDelivery />);
    expect(screen.getByTestId('product-seller-delivery')).toHaveTextContent('40');
  });

  it('draws nothing at all when there is nothing to say', () => {
    const blank = { ships: true, seller: null, grievance_officer: null, country_of_origin: '' };
    const { container, rerender } = render(<ProductSellerInfo terms={blank} withDelivery />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ProductSellerInfo terms={null} withDelivery />);
    expect(container).toBeEmptyDOMElement();
  });
});
