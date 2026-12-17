import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Routes } from 'react-router';
import { venueFoodRoutes } from '../venueFoodRoutes';

// Each page stands in as its name, so the test checks which page a path opens.
const { stub } = vi.hoisted(() => ({
  stub: (name: string) => ({ default: () => <p>{name}</p> }),
}));
vi.mock('../VenueFoodDashboardPage', () => stub('dashboard'));
vi.mock('../../venue-food-menu-page/VenueFoodMenuPage', () => stub('menu'));
vi.mock('../../venue-food-orders-page/VenueFoodOrdersPage', () => stub('orders'));
vi.mock('../../venue-food-coupons-page/VenueFoodCouponsPage', () => stub('coupons'));

const authed = (page: ReactElement) => <section aria-label="signed in">{page}</section>;

afterEach(() => {
  cleanup();
});

describe('venueFoodRoutes', () => {
  it.each([
    ['/venues/food-dashboard', 'dashboard'],
    ['/venues/food-menu', 'menu'],
    ['/venues/food-orders', 'orders'],
    ['/venues/food-coupons', 'coupons'],
  ])('opens %s inside the signed-in wrapper', (path, page) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>{venueFoodRoutes(authed)}</Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('region', { name: 'signed in' }).textContent).toBe(page);
  });
});
