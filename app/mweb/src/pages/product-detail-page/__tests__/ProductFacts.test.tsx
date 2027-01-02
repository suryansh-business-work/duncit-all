import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import ProductFacts from '../ProductFacts';

let quote: { total: number } | null = null;
const quoteFor = vi.fn();
vi.mock('../../../hooks/useDeliveryAddress', () => ({
  useDeliveryAddress: () => ({ selected: { pincode: '226010' } }),
}));
vi.mock('../../product-checkout-page/useProductShippingQuote', () => ({
  useProductShippingQuote: (...args: unknown[]) => {
    quoteFor(...args);
    return { quote };
  },
}));

const line = { product_id: 'p1', pod_id: 'pod1' };

const renderFacts = (props: Partial<Parameters<typeof ProductFacts>[0]> = {}) => {
  const onBrand = vi.fn();
  render(
    <MemoryRouter>
      <ProductFacts line={line} returnDays={7} brand={{ id: 'b1', name: 'FitCo' }} onBrand={onBrand} {...props} />
    </MemoryRouter>,
  );
  return onBrand;
};

beforeEach(() => {
  quote = null;
  quoteFor.mockReset();
});

describe('ProductFacts', () => {
  it('quotes one of the line to the picked address and shows the charge', () => {
    quote = { total: 49 };
    renderFacts();
    expect(quoteFor).toHaveBeenLastCalledWith([{ ...line, quantity: 1 }], '226010');
    const delivery = screen.getByTestId('product-fact-delivery');
    expect(delivery).toHaveTextContent('Delivery ₹49 to 226010');
    expect(delivery).toHaveTextContent('Same amount at checkout');
  });

  it('says delivery is free when the quote comes to nothing', () => {
    quote = { total: 0 };
    renderFacts();
    expect(screen.getByTestId('product-fact-delivery')).toHaveTextContent('Free delivery to 226010');
  });

  it('asks for no quote without a line, and leaves the charge to checkout', () => {
    renderFacts({ line: null, returnDays: 0, brand: null });
    expect(quoteFor).toHaveBeenLastCalledWith([], '226010');
    expect(screen.getByTestId('product-fact-delivery')).toHaveTextContent('The charge shows at checkout');
    expect(screen.getByTestId('product-fact-return')).toHaveTextContent('No returns');
    expect(screen.queryByTestId('product-fact-seller')).not.toBeInTheDocument();
  });

  it('says before the quote what the brand charges and when delivery is free', () => {
    renderFacts({ terms: { ships: true, delivery_fee: 40, free_delivery_above: 500 } });
    const delivery = screen.getByTestId('product-fact-delivery');
    expect(delivery).toHaveTextContent('40');
    expect(delivery).toHaveTextContent('500');
    expect(delivery).not.toHaveTextContent('Same amount at checkout');
  });

  it('opens the brand from the seller row', () => {
    const onBrand = renderFacts();
    fireEvent.click(screen.getByTestId('product-fact-about-brand'));
    expect(onBrand).toHaveBeenCalledWith('b1');
  });

  it('names a seller that has no brand page without offering one', () => {
    renderFacts({ brand: { id: null, name: 'FitCo' } });
    expect(screen.getByTestId('product-fact-seller')).toHaveTextContent('Sold by FitCo');
    expect(screen.queryByTestId('product-fact-about-brand')).not.toBeInTheDocument();
  });
});
