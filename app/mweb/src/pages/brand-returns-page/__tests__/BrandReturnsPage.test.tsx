import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BrandReturnsPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const returnRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'PodShopReturn',
  id,
  return_no: `RET-${id}`,
  order_no: `DUN-${id}`,
  buyer_name: 'Riya',
  items: [{ product_id: 'p1', variant_id: null, name: 'Collar', variant_label: null, qty: 2, unit_cost: 250, image_url: null }],
  reason: 'Damaged',
  comments: '',
  status: 'REQUESTED',
  gross: 500,
  decision_note: '',
  events: [],
  pickup: { awb: '', courier_name: '', status: '', tracking_status: '', last_error: null },
  refund: { status: '', amount: 0, coins: 0, error: null },
  created_at: '2026-10-01T10:00:00.000Z',
  ...over,
});

const renderReturns = (rows: unknown[], total = rows.length) =>
  renderBrandPage(<BrandReturnsPage />, {
    path: '/products/returns',
    route: '/products/returns',
    answers: { MwebBrandReturnsTable: { podShopReturnsTable: { __typename: 'PodShopReturnTablePage', total, page_size: 20, rows } } },
  });

describe('BrandReturnsPage', () => {
  it('shows each return as its own card with its value, status, items and order', async () => {
    renderReturns([returnRow('1'), returnRow('2', { created_at: '' })]);
    const first = await screen.findByTestId('brand-return-1');
    expect(first).toHaveTextContent('Return RET-1');
    expect(first).toHaveTextContent('500.00');
    expect(first).toHaveTextContent('Riya · Collar × 2');
    expect(first).toHaveTextContent('Order: DUN-1 · ');
    expect(screen.getByTestId('brand-return-status-1')).toHaveTextContent('Requested');
    // A return with no date says so with a dash rather than a blank.
    expect(screen.getByTestId('brand-return-2')).toHaveTextContent('Order: DUN-2 · —');
    expect(screen.getByTestId('brand-returns-list').querySelectorAll('li')).toHaveLength(2);
  });

  it('opens the pressed return', async () => {
    renderReturns([returnRow('1')]);
    fireEvent.click(await screen.findByTestId('brand-return-1'));
    expect(await screen.findByRole('dialog')).toHaveTextContent('RET-1');
  });

  it('pages on from the first page', async () => {
    const sent = renderReturns([returnRow('1')], 45);
    fireEvent.click(await screen.findByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('button', { name: 'Page 2 of 3', current: 'page' })).toBeInTheDocument();
    expect(sent.at(-1)?.variables.query).toMatchObject({ page: 2 });
  });
});
