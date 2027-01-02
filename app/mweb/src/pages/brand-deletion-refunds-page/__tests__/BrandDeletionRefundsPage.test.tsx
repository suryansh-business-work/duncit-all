import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BrandDeletionRefundsPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const refundRow = (id: string, error: string | null) => ({
  __typename: 'DeletionRefundRow',
  id,
  order_no: `DUN-${id}`,
  buyer_name: 'Riya',
  brand_name: 'Paws',
  currency_symbol: '₹',
  total: 499,
  cancelled_at: '2026-10-01T10:00:00.000Z',
  deletion_request_no: 'DEL-7',
  line_items: [{ name: 'Collar', qty: 1 }],
  refund: { status: error ? 'FAILED' : 'PROCESSED', amount: 499, coins: 0, razorpay_refund_id: null, refunded_at: null, error },
});

const renderRefunds = (rows: unknown[]) =>
  renderBrandPage(<BrandDeletionRefundsPage />, {
    path: '/products/deletion-refunds',
    route: '/products/deletion-refunds',
    answers: {
      MwebBrandOptions: { myEcommBrands: [] },
      MwebBrandDeletionRefunds: {
        myDeletionRefundsTable: { __typename: 'DeletionRefundTablePage', total: rows.length, page_size: 20, rows },
      },
    },
  });

describe('BrandDeletionRefundsPage', () => {
  it('shows each cancelled order as its own card, with its facts and any refund problem', async () => {
    renderRefunds([refundRow('1', null), refundRow('2', 'Card expired')]);
    const first = await screen.findByTestId('deletion-refund-1');
    expect(first).toHaveTextContent('Riya');
    expect(first).toHaveTextContent('Deletion requestDEL-7');
    expect(first).toHaveTextContent('BrandPaws');
    expect(screen.queryByTestId('deletion-refund-error-1')).toBeNull();
    expect(screen.getByTestId('deletion-refund-error-2')).toHaveTextContent('Refund problem: Card expired');
    expect(screen.getByTestId('deletion-refunds-list').querySelectorAll('li')).toHaveLength(2);
  });

  it('opens the pressed order', async () => {
    renderRefunds([refundRow('1', null)]);
    fireEvent.click(await screen.findByTestId('deletion-refund-1'));
    expect(screen.getByTestId('where')).toHaveTextContent('/products/orders/1');
  });
});
