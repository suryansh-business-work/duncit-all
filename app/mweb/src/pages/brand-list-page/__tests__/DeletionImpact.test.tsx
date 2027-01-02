import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import DeletionImpact from '../deletion-request/DeletionImpact';
import type { DeletionPreview } from '../queries';

vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDate: (d: string) => `on:${d}` }),
}));

const order = {
  id: 'o1',
  order_no: 'ORD-1',
  fulfilment_status: 'SHIPPED',
  created_at: '2099-01-02',
  buyer_name: 'Riya',
  total: 598,
  currency_symbol: null,
  units: 2,
};

const preview = (impact: Partial<DeletionPreview['impact']> = {}): DeletionPreview => ({
  kind: 'BRAND',
  window: { earliest: '2099-01-08', latest: '2099-01-31' },
  impact: {
    open_orders: 3,
    open_returns: 0,
    orders: [order],
    products: [
      { id: 'p1', product_name: 'Dog treats', is_active: true },
      { id: 'p2', product_name: 'Pet shampoo', is_active: false },
    ],
    ...impact,
  },
});

describe('DeletionImpact', () => {
  it('keeps both lists folded behind their counts until each is tapped', () => {
    render(<DeletionImpact preview={preview()} />);

    const orders = screen.getByTestId('deletion-orders-fold');
    const products = screen.getByTestId('deletion-products-fold');
    expect(orders).toHaveTextContent('Running orders (3)Tap to see each buyer and amount');
    expect(products).toHaveTextContent('Products deleted with this brand (2)Tap to see the list');
    expect(screen.queryByTestId('deletion-orders')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deletion-products')).not.toBeInTheDocument();

    fireEvent.click(orders);
    expect(screen.getByTestId('deletion-orders')).toHaveTextContent(/ORD-1.*Riya.*on:2099-01-02.*Showing the oldest 1 of 3/);
    fireEvent.click(products);
    expect(screen.getByTestId('deletion-products')).toHaveTextContent('Dog treats');
    expect(screen.getByTestId('deletion-product-paused-p2')).toBeInTheDocument();
    expect(screen.queryByTestId('deletion-product-paused-p1')).not.toBeInTheDocument();
  });

  it('offers no fold for a list with nothing in it', () => {
    render(<DeletionImpact preview={preview({ open_orders: 0, orders: [], products: [] })} />);
    expect(screen.getByTestId('deletion-impact')).toBeInTheDocument();
    expect(screen.queryByTestId('deletion-orders-fold')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deletion-products-fold')).not.toBeInTheDocument();
  });
});
