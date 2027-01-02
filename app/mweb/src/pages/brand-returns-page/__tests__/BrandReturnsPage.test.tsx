import { fireEvent, screen, waitFor } from '@testing-library/react';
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

  it('folds the pickup, refund and history, each saying where it stands, until pressed', async () => {
    renderReturns([
      returnRow('1', {
        pickup: { awb: 'AWB-9', courier_name: '', status: '', tracking_status: '', last_error: null },
        events: [{ status: 'REQUESTED', note: 'Box opened', by: 'Riya', at: '2026-10-01T10:00:00.000Z' }],
      }),
    ]);
    fireEvent.click(await screen.findByTestId('brand-return-1'));
    const pickup = await screen.findByTestId('brand-return-pickup-section');
    expect(pickup).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('AWB-9')).toBeNull();
    fireEvent.click(pickup);
    expect(screen.getByRole('dialog')).toHaveTextContent('AWB-9');
    fireEvent.click(screen.getByTestId('brand-return-history-section'));
    expect(screen.getByText('Box opened — Riya')).toBeInTheDocument();
    fireEvent.click(pickup);
    expect(screen.getByRole('dialog')).not.toHaveTextContent('AWB-9');
  });

  it('opens what needs attention: a failed pickup and a failed refund', async () => {
    renderReturns([
      returnRow('1', {
        status: 'APPROVED',
        pickup: { awb: '', courier_name: '', status: '', tracking_status: '', last_error: 'Courier refused' },
        refund: { status: 'FAILED', amount: 500, coins: 5, error: 'Bank declined' },
      }),
    ]);
    fireEvent.click(await screen.findByTestId('brand-return-1'));
    expect(await screen.findByTestId('brand-return-pickup-error')).toHaveTextContent('Courier refused');
    expect(screen.getByTestId('brand-return-refund-error')).toHaveTextContent('Bank declined');
    expect(screen.getByTestId('return-retry-pickup')).toBeInTheDocument();
    expect(screen.getByTestId('return-retry-refund')).toBeInTheDocument();
  });

  it('offers a requested return both decisions, and a closed one none', async () => {
    renderReturns([returnRow('1'), returnRow('2', { status: 'REFUNDED' })]);
    fireEvent.click(await screen.findByTestId('brand-return-1'));
    expect(await screen.findByTestId('return-reject')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('return-approve'));
    expect(screen.queryByTestId('return-detail')).toBeNull();
    fireEvent.click(screen.getByTestId('return-dialog-close'));
    fireEvent.click(await screen.findByTestId('brand-return-2'));
    expect(await screen.findByTestId('return-detail')).toBeInTheDocument();
    expect(screen.queryByTestId('return-approve')).toBeNull();
  });

  it('pages on from the first page', async () => {
    const sent = renderReturns([returnRow('1')], 45);
    fireEvent.click(await screen.findByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(screen.getByTestId('brand-returns-pager-page-of')).toHaveTextContent('Page 2 of 3'));
    // Rows redraw once the second page lands and ask for the date settings again,
    // so the table's own requests are read by name rather than as "the last one".
    const asked = () => sent.filter(({ name }) => name === 'MwebBrandReturnsTable').map(({ variables }) => variables.query);
    await waitFor(() => expect(asked().at(-1)).toMatchObject({ page: 2 }));
    expect(asked()[0]).toMatchObject({ page: 1 });
  });
});
