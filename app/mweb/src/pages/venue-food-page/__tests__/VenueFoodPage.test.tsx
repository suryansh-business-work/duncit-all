import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { ReactNode } from 'react';

import type { FoodAccountMode } from '@duncit/venue-food';
import VenueFoodPage, { type VenueFoodTool } from '..';

/**
 * The food tools themselves are @duncit/venue-food's, with their own suites.
 * They are stubbed to print what this page hands them, so this suite covers
 * the page's own job: which tool it mounts for the selected venue, on which
 * half of the food block, and where a venue that serves no food is sent.
 */
const h = vi.hoisted(() => ({
  venue: null as null | { id: string; venue_name: string; offers_food: boolean; status: string },
  menuProps: null as Record<string, unknown> | null,
}));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ data: { myVenues: h.venue ? [h.venue] : [] }, loading: false, error: undefined }),
}));
vi.mock('../../../hooks/useSelectedVenue', () => ({
  useSelectedVenue: () => ({ venue: h.venue, selectVenue: vi.fn() }),
}));
vi.mock('../../venue-manage-page/VenuePageFrame', () => ({
  default: (p: { title: string; children: ReactNode }) => (
    <main>
      <h1>{p.title}</h1>
      {p.children}
    </main>
  ),
}));
vi.mock('../AddRazorpayAccount', () => ({
  default: ({ select }: { select: (id: string) => void }) => (
    <button type="button" onClick={() => select('c9')}>
      Add Razorpay account
    </button>
  ),
}));
vi.mock('@duncit/venue-food', async (orig) => ({
  ...(await orig<object>()),
  VenueFoodMenu: (props: Record<string, unknown> & { settingsAction?: ReactNode; notApprovedAction?: ReactNode }) => {
    h.menuProps = props;
    return (
      <section data-testid="stub-menu">
        {`${String(props.venueId)}:${String(props.part)}`}
        {props.settingsAction}
        {props.notApprovedAction}
      </section>
    );
  },
  VenueFoodDashboard: (p: { venueId: string }) => <section data-testid="stub-dashboard">{p.venueId}</section>,
  VenueFoodOrders: (p: { venueId: string }) => <section data-testid="stub-orders">{p.venueId}</section>,
  VenueKitchenScreens: (p: { venueId: string }) => <section data-testid="stub-kitchen">{p.venueId}</section>,
  VenueFoodCoupons: (p: { venueId: string }) => <section data-testid="stub-coupons">{p.venueId}</section>,
}));

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

const open = (tool: VenueFoodTool, offersFood = true) => {
  h.venue = { id: 'v1', venue_name: 'Blue Kettle', offers_food: offersFood, status: 'APPROVED' };
  render(
    <MemoryRouter initialEntries={['/tool']}>
      <Routes>
        <Route path="/tool" element={<VenueFoodPage tool={tool} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
};

beforeEach(() => {
  h.menuProps = null;
});

describe('VenueFoodPage', () => {
  it('mounts the Food Menu on its dishes half, for a venue that serves no food too', () => {
    open('food-menu', false);
    expect(screen.getByRole('heading', { name: 'Food Menu' })).toBeInTheDocument();
    expect(screen.getByTestId('stub-menu')).toHaveTextContent('v1:menu');
    expect(h.menuProps).toMatchObject({ surface: 'mweb', mode: 'owner', uploadSurface: 'MWEB' });
  });

  it('hands the Food Menu the way to Food Settings, where food is switched on', () => {
    open('food-menu', false);
    // Once for a venue with food switched off, once for one not approved yet.
    const [link] = screen.getAllByTestId('venue-food-menu-open-settings');
    expect(link).toHaveTextContent('Open Food Settings');
    fireEvent.click(link);
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/food-settings');
  });

  it('mounts Food Settings on the settings half, for a venue that serves no food too', () => {
    open('food-settings', false);
    expect(screen.getByRole('heading', { name: 'Food Settings' })).toBeInTheDocument();
    expect(screen.getByTestId('stub-menu')).toHaveTextContent('v1:settings');
    expect(h.menuProps?.settingsAction).toBeUndefined();
    // Food Settings opens at any status, so there is nowhere else to send the owner.
    expect(h.menuProps?.notApprovedAction).toBeUndefined();
  });

  it('stops the coupons of a venue that serves no food, and opens Food Settings in the app', () => {
    open('food-coupons', false);
    expect(screen.getByTestId('venue-food-coupons-no-food')).toBeInTheDocument();
    expect(screen.queryByTestId('stub-coupons')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Open Food Settings' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/food-settings');
  });

  it('adds a Razorpay account in the app itself', () => {
    open('food-settings');
    expect(h.menuProps?.sectionRows).toBe(true);
    const account = h.menuProps?.account as FoodAccountMode;
    if (account.kind !== 'picker') throw new Error('mWeb picks a saved account');
    const select = vi.fn();
    render(<>{account.addAccount?.(select)}</>);
    fireEvent.click(screen.getByRole('button', { name: 'Add Razorpay account' }));
    expect(select).toHaveBeenCalledWith('c9');
  });

  it.each([
    ['food-dashboard', 'stub-dashboard'],
    ['food-coupons', 'stub-coupons'],
  ] as const)('mounts %s for a venue that serves food', (tool, stub) => {
    open(tool);
    expect(screen.getByTestId(stub)).toHaveTextContent('v1');
  });

  it('mounts the orders board with the kitchen screens for a venue that serves food', () => {
    open('food-orders');
    expect(screen.getByTestId('stub-orders')).toHaveTextContent('v1');
    expect(screen.getByTestId('stub-kitchen')).toHaveTextContent('v1');
  });
});
