/**
 * Host Options → Host Share and Your Categories on the Partner console: the
 * same payout lines and category paths mWeb and the app show a host, read
 * from the same queries' fields.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../__tests__/render';
import HostSharePage from './HostSharePage';
import HostCategoriesPage from './HostCategoriesPage';
import { PARTNER_HOST_CATEGORIES, PARTNER_HOST_PAYOUTS, type PartnerHostPayout } from './queries';

afterEach(cleanup);

const payoutsMock = (myHostPayouts: PartnerHostPayout[], currency_symbol = '₹') => ({
  request: { query: PARTNER_HOST_PAYOUTS, variables: {} },
  result: { data: { myHostPayouts, publicFinanceSettings: { currency_symbol } } },
});

const breakdown = (over: Partial<NonNullable<PartnerHostPayout['breakdown']>>) => ({
  version: null,
  share_amount: null,
  commission_pct: null,
  commission_amount: null,
  venue_bill: null,
  gst_pct: null,
  gst_amount: null,
  duncit_pct: null,
  duncit_amount: null,
  payout_pct: null,
  payout_amount: null,
  ...over,
});

const V2: PartnerHostPayout = {
  id: 'p-2',
  pod_title: 'Sunset Yoga',
  status: 'APPROVED',
  amount_requested: 900,
  approved_amount: 850,
  breakdown: breakdown({ version: 2, share_amount: 1000, commission_pct: 10, commission_amount: 100, payout_amount: 900 }),
};

const V1: PartnerHostPayout = {
  id: 'p-1',
  pod_title: 'Pottery Night',
  status: 'PENDING',
  amount_requested: 420,
  approved_amount: null,
  breakdown: breakdown({
    version: 1,
    venue_bill: 600,
    gst_pct: 18,
    gst_amount: 108,
    duncit_pct: 12,
    duncit_amount: 72,
    payout_pct: 70,
    payout_amount: 420,
  }),
};

describe('Host Share', () => {
  it('lists each payout with its breakdown, status and payable amount', async () => {
    renderWithProviders(<HostSharePage />, { mocks: [payoutsMock([V2, V1])] });

    const v2 = await screen.findByTestId('host-share-row-p-2');
    expect(within(v2).getByText('Sunset Yoga')).toBeTruthy();
    expect(within(v2).getByText('APPROVED')).toBeTruthy();
    expect(within(v2).getByText('Your amount')).toBeTruthy();
    expect(within(v2).getByText('₹1000.00')).toBeTruthy();
    expect(within(v2).getByText('− Commission (10%)')).toBeTruthy();
    // Finance approved less than the breakdown worked out: the approved figure is paid.
    expect(within(v2).getByText('Payout')).toBeTruthy();
    expect(within(v2).getByText('₹850.00')).toBeTruthy();

    const v1 = screen.getByTestId('host-share-row-p-1');
    expect(within(v1).getByText('₹600.00')).toBeTruthy();
    expect(within(v1).getByText('₹108.00')).toBeTruthy();
    expect(within(v1).getByText('₹420.00')).toBeTruthy();
    expect(screen.queryByTestId('host-share-empty')).toBeNull();
  });

  it('writes amounts in the currency Finance set', async () => {
    renderWithProviders(<HostSharePage />, { mocks: [payoutsMock([V2], '$')] });
    expect(within(await screen.findByTestId('host-share-row-p-2')).getByText('$850.00')).toBeTruthy();
  });

  it('says what to do when there is no payout yet', async () => {
    renderWithProviders(<HostSharePage />, { mocks: [payoutsMock([])] });
    expect((await screen.findByTestId('host-share-empty')).textContent).toBe('Complete a pod to see your share here.');
  });

  it('shows the server error instead of an empty list', async () => {
    renderWithProviders(<HostSharePage />, {
      mocks: [{ request: { query: PARTNER_HOST_PAYOUTS, variables: {} }, error: new Error('Payouts are unavailable') }],
    });
    expect((await screen.findByTestId('host-share-error')).textContent).toBe('Payouts are unavailable');
    expect(screen.queryByTestId('host-share-empty')).toBeNull();
  });

  it('heads the page with its title and an ⓘ that explains it', async () => {
    renderWithProviders(<HostSharePage />, { mocks: [payoutsMock([])] });
    expect(screen.getByRole('heading', { level: 1, name: 'Host Share' })).toBeTruthy();
    fireEvent.mouseOver(screen.getByRole('button', { name: 'About Host Share' }));
    expect((await screen.findByRole('tooltip')).textContent).toContain('What you earned from each completed pod');
  });
});

const categoriesMock = (host_categories: { super_category_name: string; category_name: string; sub_category_name: string }[]) => ({
  request: { query: PARTNER_HOST_CATEGORIES, variables: {} },
  result: { data: { myHost: { host_categories } } },
});

describe('Your Categories', () => {
  it('lists every approved category path and links to the application in this console', async () => {
    renderWithProviders(<HostCategoriesPage />, {
      mocks: [
        categoriesMock([
          { super_category_name: 'Wellness', category_name: 'Yoga', sub_category_name: 'Hatha' },
          { super_category_name: 'Arts', category_name: 'Pottery', sub_category_name: '' },
        ]),
      ],
    });

    const rows = await screen.findAllByTestId('host-category-row');
    expect(rows.map((row) => row.textContent)).toEqual(['Wellness › Yoga › Hatha', 'Arts › Pottery']);
    const apply = screen.getByTestId('host-categories-apply');
    expect(apply.textContent).toContain('Host a new category');
    expect(apply.getAttribute('href')).toBe('/host/apply');
    // In-app: no new tab, and following it moves this console's router.
    expect(apply.getAttribute('target')).toBeNull();
    fireEvent.click(apply);
    expect(screen.getByTestId('location').textContent).toBe('/host/apply');
  });

  it('still offers the application when the host has no category yet', async () => {
    renderWithProviders(<HostCategoriesPage />, { mocks: [categoriesMock([])] });
    expect(await screen.findByRole('heading', { level: 1, name: 'Your Categories' })).toBeTruthy();
    expect(screen.queryByTestId('host-categories-list')).toBeNull();
    expect(screen.getByTestId('host-categories-apply')).toBeTruthy();
  });

  it('shows the server error', async () => {
    renderWithProviders(<HostCategoriesPage />, {
      mocks: [{ request: { query: PARTNER_HOST_CATEGORIES, variables: {} }, error: new Error('Categories are unavailable') }],
    });
    expect((await screen.findByTestId('host-categories-error')).textContent).toBe('Categories are unavailable');
  });
});
