/**
 * The reading seat (Loyalty's FINANCE_USER): every coupon opens and nothing can
 * be created, edited or deleted. The real table draws the rows here, so an
 * action column left behind would show.
 */
import { useRef } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { MemoryRouter, Route, Routes } from 'react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CouponsPage from '../src/CouponsPage';
import CouponsTable from '../src/CouponsTable';
import CouponDetailPage from '../src/detail/CouponDetailPage';
import type { CouponRow } from '../src/queries';

const ROW: CouponRow = {
  id: 'c-1',
  code: 'SUMMER25',
  description: 'Summer sale',
  discount_pct: 25,
  scope: 'GLOBAL',
  pod_id: null,
  pod: null,
  valid_from: null,
  valid_until: null,
  max_uses: 100,
  per_user_limit: null,
  min_order_amount: 0,
  used_count: 7,
  is_active: true,
  created_at: '2026-08-01T12:00:00.000Z',
  updated_at: '2026-08-02T12:00:00.000Z',
};

const h = vi.hoisted(() => ({
  operationName: (document: { definitions?: { name?: { value?: string } }[] }): string =>
    document?.definitions?.[0]?.name?.value ?? '',
  queries: {} as Record<string, unknown>,
  fetchRows: vi.fn(),
}));

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useApolloClient: () => ({}),
  useQuery: (document: Parameters<typeof h.operationName>[0]) =>
    h.queries[h.operationName(document)] ?? { data: undefined, loading: false, error: undefined, refetch: vi.fn() },
  useMutation: () => [vi.fn()],
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => vi.fn(),
}));
vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  useApolloTableFetch: () => h.fetchRows,
}));

const theme = createTheme();

const mount = (canWrite?: boolean, address = '/coupons') =>
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/coupons" element={<CouponsPage canWrite={canWrite} />} />
          <Route path="/coupons/:couponId" element={<CouponDetailPage canWrite={canWrite} />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );

const idle = (data: unknown) => ({ data, loading: false, error: undefined, refetch: vi.fn().mockResolvedValue({}) });

beforeEach(() => {
  globalThis.localStorage.clear();
  h.fetchRows.mockImplementation(async () => ({ rows: [ROW], total: 1 }));
  h.queries = {
    Coupon: idle({ coupon: ROW }),
    CouponStats: idle({
      couponStats: {
        used_count: 7, unique_users: 6, total_discount: 4300, order_value: 28000,
        remaining_uses: 93, last_redeemed_at: null, currency_symbol: '₹',
      },
    }),
    CouponPods: idle({ pods: [] }),
  };
});

const WRITES = ['New coupon', 'Edit coupon', 'Delete coupon'];

describe('the list', () => {
  it('shows the coupons and none of the buttons to a seat that may only read', async () => {
    mount(false);
    expect(await screen.findByText('SUMMER25')).toBeInTheDocument();
    for (const name of WRITES) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  }, 30_000);

  it('still opens the coupon a reader clicks', async () => {
    mount(false);
    fireEvent.click(await screen.findByText('SUMMER25'));
    expect(await screen.findByText('93 left')).toBeInTheDocument();
  }, 30_000);

  it('keeps every button for a writer, and for a console that never says', async () => {
    const writer = mount(true);
    await screen.findByText('SUMMER25');
    for (const name of WRITES) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    writer.unmount();

    mount();
    await screen.findByText('SUMMER25');
    for (const name of WRITES) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  }, 30_000);
});

describe('one coupon', () => {
  it('shows its facts and figures to a reader, without Edit or Delete', async () => {
    mount(false, '/coupons/c-1');
    expect(await screen.findByText('SUMMER25')).toBeInTheDocument();
    expect(screen.getByText('93 left')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it('keeps Edit and Delete for a writer', async () => {
    mount(true, '/coupons/c-1');
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });
});

describe('the table alone', () => {
  function Host({ onEdit, onDelete }: Readonly<{ onEdit?: () => void; onDelete?: () => void }>) {
    const refetchRef = useRef<(() => void) | null>(null);
    return <CouponsTable tableId="coupons-read" fetchRows={h.fetchRows} refetchRef={refetchRef} onEdit={onEdit} onDelete={onDelete} />;
  }

  it.each([
    ['neither action is given', {}],
    ['only one of the two is given', { onEdit: vi.fn() }],
  ])('has no row actions when %s', async (_name, actions) => {
    render(<Host {...actions} />);
    await waitFor(() => expect(screen.getByText('SUMMER25')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Edit coupon' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete coupon' })).not.toBeInTheDocument();
  }, 30_000);
});
