import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { EngagementPartner } from '@duncit/gql-types';

/** A host with an account, a phone and recent activity; each suite overrides what it tests. */
export const partner = (over: Partial<EngagementPartner> = {}): EngagementPartner => ({
  __typename: 'EngagementPartner',
  id: 'p1',
  kind: 'HOST',
  ref_id: 'h1',
  ref_no: 'H-001',
  user_id: 'u1',
  name: 'Asha Rao',
  phone: '+919800000001',
  email: 'asha@example.com',
  city: 'Lucknow',
  is_active: true,
  onboarded_at: '2026-01-10T00:00:00.000Z',
  pods_total: 12,
  pods_conducted: 9,
  pods_upcoming: 2,
  pods_last_30d: 3,
  last_pod_at: '2026-12-01T10:00:00.000Z',
  next_pod_at: null,
  clubs_count: 0,
  units_sold: 0,
  orders_count: 0,
  revenue: 0,
  last_sale_at: null,
  last_seen_at: '2026-12-20T10:00:00.000Z',
  platforms: ['ANDROID'],
  events_30d: 40,
  sessions_30d: 5,
  last_event_at: '2026-12-20T10:00:00.000Z',
  errors_30d: 1,
  open_tickets: 1,
  tickets_total: 2,
  reports_total: 0,
  calls_count: 0,
  last_contacted_at: null,
  last_activity_at: '2026-12-20T10:00:00.000Z',
  inactive: false,
  ...over,
});

/** Where the router is now, so a suite can read the URL a click wrote. */
export function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

export function renderAt(ui: ReactElement, { mocks = [], route = '/' }: { mocks?: MockedResponse[]; route?: string } = {}) {
  return render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={[route]}>
        {ui}
        <LocationProbe />
      </MemoryRouter>
    </MockedProvider>
  );
}

/** The search part of the URL the router is on now. */
export const searchNow = (getByTestId: (id: string) => HTMLElement) => new URLSearchParams(getByTestId('location').textContent?.split('?')[1] ?? '');
