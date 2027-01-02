import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { brandRow, connected } from '@duncit/brand-studio/test-fixtures';
import type { ScriptedAnswer } from '@duncit/brand-studio/test-link';
import BrandDetailsPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const brand = (over: Record<string, unknown> = {}) => {
  const integrations = connected(false, false);
  return {
    myEcommBrand: brandRow({
      ...over,
      integrations: { ...integrations, razorpay: { ...integrations.razorpay, identifier: null } },
    }),
  };
};

const renderDetails = (answer: ScriptedAnswer) =>
  renderBrandPage(<BrandDetailsPage />, {
    path: '/products/brands/:brandId',
    route: '/products/brands/b1',
    answers: { MwebMyEcommBrand: answer },
  });
const where = () => screen.getByTestId('where').textContent;

describe('BrandDetailsPage', () => {
  it.each([
    ['brand-details-setup', '/ecomm-brand/b1/edit'],
    ['brand-details-products', '/ecomm-brand/b1/products'],
    ['brand-details-settings', '/ecomm-brand/b1/settings'],
    ['brand-details-warehouses', '/products/warehouses?brand=b1'],
    ['brand-details-connect', '/ecomm-brand/b1/edit?step=integration'],
  ])('opens %s inside the app', async (button, address) => {
    renderDetails(brand({ status: 'APPROVED' }));
    fireEvent.click(await screen.findByTestId(button));
    expect(where()).toBe(address);
  });

  it('lists the doors as products, pickup addresses, setup, then settings', async () => {
    renderDetails(brand({ status: 'APPROVED' }));
    await screen.findByTestId('brand-details-setup');
    const doors = screen.getAllByTestId(/^brand-details-(products|warehouses|setup|settings)$/);
    expect(doors.map((door) => door.dataset.testid)).toEqual([
      'brand-details-products',
      'brand-details-warehouses',
      'brand-details-setup',
      'brand-details-settings',
    ]);
  });

  it('offers no products until the brand is approved, and its setup stays editable', async () => {
    renderDetails(brand({ status: 'DRAFT' }));
    expect(await screen.findByTestId('brand-details-setup')).toHaveTextContent('Edit setup');
    expect(screen.queryByTestId('brand-details-products')).toBeNull();
  });

  const DUNCIT_COURIER = { shipping_mode: 'DUNCIT_COURIER' };
  const PAID = { integrations: { shiprocket: { connected: true }, razorpay: { connected: true, identifier: 'rzp_live_9' } } };
  it.each([
    ['approved but not connected', { status: 'APPROVED' }, /Not live yet/, true],
    ['live', { status: 'APPROVED', live: true, live_since: '2026-10-06T00:00:00.000Z', ...PAID }, /Your brand is live/, false],
    ['connected and waiting for approval', { status: 'SUBMITTED', ...DUNCIT_COURIER, ...PAID }, /goes live as soon as it is approved/, false],
    ['in setup with nothing connected', { status: 'DRAFT', integrations: null }, /only once both/, true],
  ])('says where a brand %s stands on going live', async (_case, over, words, connect) => {
    const full = brand(over);
    const row = 'integrations' in over ? { myEcommBrand: { ...full.myEcommBrand, integrations: over.integrations } } : full;
    renderDetails(row);
    expect(await screen.findByTestId('brand-go-live-status')).toHaveTextContent(words);
    expect(screen.queryAllByTestId('brand-details-connect')).toHaveLength(connect ? 1 : 0);
  });

  it('shows the facts on file, and a dash for what is not', async () => {
    renderDetails(
      brand({
        logo_url: 'https://cdn.example.com/paws.png',
        tagline: 'Pet things',
        brand_no: 'BR-1',
        completion: { percent: 90 },
        product_categories: ['Pets', 'Toys'],
        contact_email: 'hi@paws.in',
        reviewer_notes: 'Looks good',
      }),
    );
    expect(await screen.findByTestId('brand-completion')).toHaveTextContent('90%');
    const facts = screen.getByTestId('brand-facts');
    expect(facts).toHaveTextContent('Pets, Toys');
    expect(facts).toHaveTextContent('Looks good');
    expect(screen.getByTestId('brand-details-header')).toHaveTextContent('Pet things · BR-1');
  });

  it('writes a dash where a new brand has nothing yet', async () => {
    renderDetails(
      brand({ brand_name: '', brand_no: '', logo_url: '', tagline: '', completion: null, product_categories: null, contact_email: '', reviewer_notes: '' }),
    );
    expect(await screen.findByTestId('brand-completion')).toHaveTextContent('0%');
    expect(screen.getByTestId('brand-facts')).toHaveTextContent('—');
    // No logo: the avatar is the name's first letter.
    expect(screen.getByTestId('brand-details-header')).toHaveTextContent('UUntitled brand');
  });

  it('says the brand could not be found', async () => {
    renderDetails({ myEcommBrand: null });
    expect(await screen.findByTestId('brand-details-empty')).toBeInTheDocument();
  });

  it('shows why loading failed and reads it again on retry', async () => {
    let reads = 0;
    renderDetails(() => {
      reads += 1;
      return reads === 1 ? new Error('Server is down') : brand({ brand_name: 'Aurora Pets' });
    });
    expect(await screen.findByTestId('brand-details-error')).toHaveTextContent('Server is down');
    fireEvent.click(screen.getByTestId('brand-details-retry'));
    expect(await screen.findByTestId('brand-details-header')).toHaveTextContent('Aurora Pets');
  });
});

describe('its sales and its activity log', () => {
  const analytics = (over: Record<string, unknown> = {}) => ({
    brandAnalytics: {
      days: 30,
      since: '2026-11-28T00:00:00.000Z',
      orders: 12,
      units_sold: 15,
      gross_revenue: 150000,
      net_earnings: 120000,
      average_order_value: 12500,
      product_views: 900,
      product_clicks: 80,
      total_products: 5,
      live_products: 2,
      trend: [
        { date: '2026-12-26', orders: 4, gross_revenue: 50000 },
        { date: '2026-12-27', orders: 8, gross_revenue: 100000 },
      ],
      top_products: [{ product_id: 'p1', name: 'Collar', units_sold: 9, gross_revenue: 90000, net_earnings: 7200 }],
      ...over,
    },
  });
  const LOG = {
    id: 'l1',
    field: 'tagline',
    field_label: 'Tagline',
    old_value: '',
    new_value: 'Pet things',
    action: 'UPDATE',
    actor_type: 'OWNER',
    actor_name: 'Asha',
    source: 'NATIVE',
    created_at: '2026-12-01T10:00:00.000Z',
  };
  const openTab = (tab: string, answers: Readonly<Record<string, ScriptedAnswer>>) =>
    renderBrandPage(<BrandDetailsPage />, {
      path: '/products/brands/:brandId',
      route: `/products/brands/b1?selectedtab=${tab}`,
      answers: { MwebMyEcommBrand: brand(), ...answers },
    });

  it('opens on the overview, and each tab from the strip', async () => {
    renderDetails(brand());
    expect(await screen.findByTestId('brand-go-live')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('brand-details-tab-analytics'));
    expect(await screen.findByTestId('brand-analytics')).toBeInTheDocument();
    expect(screen.queryByTestId('brand-go-live')).toBeNull();
    fireEvent.click(screen.getByTestId('brand-details-tab-logs'));
    expect(await screen.findByTestId('brand-logs')).toBeInTheDocument();
  });

  it('shows the last 30 days, then the window picked', async () => {
    const sent = openTab('analytics', {
      MwebBrandAnalytics: (vars) =>
        vars.days === 7 ? analytics({ days: 7, orders: 0, trend: [], top_products: [] }) : analytics(),
    });
    expect(await screen.findByTestId('brand-analytics-tile-gross')).toHaveTextContent('₹1,50,000');
    expect(screen.getByTestId('brand-analytics-tile-live')).toHaveTextContent('2 of 5');
    expect(screen.getByRole('img', { name: /last 30 days: 12 in total, at most 8/ })).toBeInTheDocument();
    expect(screen.getByTestId('brand-analytics-top')).toHaveTextContent('Net earnings: ₹7,200');
    fireEvent.click(screen.getByTestId('brand-analytics-window-7'));
    expect(await screen.findByTestId('brand-analytics-none')).toHaveTextContent('last 7 days');
    expect(screen.getByTestId('brand-analytics-top')).toHaveTextContent('No products sold');
    expect(sent.filter(({ name }) => name === 'MwebBrandAnalytics').map(({ variables }) => variables)).toEqual([
      { id: 'b1', days: 30 },
      { id: 'b1', days: 7 },
    ]);
  });

  it('retries sales that would not load, and keeps the last figures when a window fails', async () => {
    let reads = 0;
    openTab('analytics', {
      MwebBrandAnalytics: (vars) => {
        reads += 1;
        return reads === 1 || vars.days === 90 ? new Error('Server is down') : analytics();
      },
    });
    expect(await screen.findByTestId('brand-analytics-error')).toHaveTextContent('Server is down');
    fireEvent.click(screen.getByTestId('brand-analytics-retry'));
    expect(await screen.findByTestId('brand-analytics-tile-orders')).toHaveTextContent('12');
    fireEvent.click(screen.getByTestId('brand-analytics-window-90'));
    expect(await screen.findByTestId('brand-analytics-stale')).toHaveTextContent('Server is down');
    expect(screen.getByTestId('brand-analytics-tile-orders')).toBeInTheDocument();
  });

  it('lists every change with who made it, page by page', async () => {
    const sent = openTab('logs', {
      MwebBrandChangeLogs: { entityChangeLogsTable: { total: 45, page_size: 20, rows: [LOG] } },
    });
    const row = await screen.findByTestId('brand-log-l1');
    expect(row).toHaveTextContent('New value: Pet things');
    expect(row).toHaveTextContent('Old value: —');
    expect(row).toHaveTextContent('Asha · Owner · App');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    const asked = () => sent.filter(({ name }) => name === 'MwebBrandChangeLogs');
    await waitFor(() => expect(asked()).toHaveLength(2));
    expect(asked().map(({ variables }) => variables)).toMatchObject([
      { id: 'b1', query: { page: 1, sort_by: 'created_at' } },
      { id: 'b1', query: { page: 2 } },
    ]);
  });

  it('says when nothing was changed yet, or the log would not load', async () => {
    let reads = 0;
    openTab('logs', {
      MwebBrandChangeLogs: () => {
        reads += 1;
        return reads === 1
          ? new Error('Server is down')
          : { entityChangeLogsTable: { total: 0, page_size: 20, rows: [] } };
      },
    });
    expect(await screen.findByTestId('brand-logs-error')).toHaveTextContent('Server is down');
    fireEvent.click(screen.getByTestId('brand-logs-retry'));
    expect(await screen.findByTestId('brand-logs-empty')).toHaveTextContent('No changes recorded');
  });
});
