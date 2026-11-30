/**
 * Loyalty > Coupons — where the screens live, who gets the buttons, and that
 * they are on the menu. The screens themselves are @duncit/coupons' own suite.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useParams } from 'react-router';
import { resetUserContext, userContextControls } from './mocks/user-context';

vi.mock('@duncit/coupons', () => ({
  CouponsPage: ({ canWrite }: { canWrite?: boolean }) => <div>coupons writable:{String(canWrite)}</div>,
  CouponDetailPage: ({ canWrite }: { canWrite?: boolean }) => (
    <div>
      coupon {useParams().couponId} writable:{String(canWrite)}
    </div>
  ),
}));
// The other screens have suites of their own; the route table is what this one mounts.
vi.mock('../../src/pages/dashboard/DashboardPage', () => ({ default: () => <div>dashboard</div> }));
vi.mock('../../src/runtime', () => ({
  runtime: { LoginPage: () => <div>login</div>, session: { getToken: () => 'token' } },
}));
vi.mock('../../src/components/LoyaltyAppShell', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div data-testid="console">{children}</div>,
}));

import App from '../../src/App';
import { appConfig } from '../../src/config/app-config';

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => resetUserContext());

describe('the screens', () => {
  it.each(['LOYALTY_MANAGER', 'FINANCE_MANAGER', 'SUPER_ADMIN'])('give %s the buttons, on the list and on one coupon', (role) => {
    userContextControls.user = { roles: [role] };
    const list = open('/coupons');
    expect(screen.getByTestId('console')).toHaveTextContent('coupons writable:true');
    list.unmount();
    open('/coupons/c-1');
    expect(screen.getByTestId('console')).toHaveTextContent('coupon c-1 writable:true');
  });

  it.each([['FINANCE_USER'], ['CITY_ADMIN']])('let %s read without them', (role) => {
    userContextControls.user = { roles: [role] };
    const list = open('/coupons');
    expect(screen.getByText('coupons writable:false')).toBeInTheDocument();
    list.unmount();
    open('/coupons/c-1');
    expect(screen.getByText('coupon c-1 writable:false')).toBeInTheDocument();
  });

  it('offer no buttons while it is not known yet who is signed in', () => {
    open('/coupons');
    expect(screen.getByText('coupons writable:false')).toBeInTheDocument();
  });
});

describe('the menu', () => {
  it('lists Coupons once, by its translation key', () => {
    const coupons = appConfig.nav.filter((item) => 'to' in item && item.to === '/coupons');
    expect(coupons).toEqual([{ label: 'Coupons', labelKey: 'shell.nav.coupons', to: '/coupons', icon: 'percent' }]);
  });
});
