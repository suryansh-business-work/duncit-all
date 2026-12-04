import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

/** Where the router is now, so a test can follow a link. */
function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

/** A component inside a mocked Apollo client (answers come from `mocks` only) and a memory router. */
export const renderWithProviders = (
  ui: ReactElement,
  options: { mocks?: MockedResponse[]; route?: string } = {},
) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={options.mocks ?? []}>
      <MemoryRouter initialEntries={[options.route ?? '/']}>
        <Routes>
          <Route path="*" element={ui} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </MockedProvider>,
  );

export const hostRow = (over: Record<string, unknown> = {}) => ({
  user_id: 'host-1',
  name: 'Meera Nair',
  photo_url: null,
  phone: '+91 98765 43210',
  whatsapp: '+91 98765-43211',
  email: 'meera@example.com',
  last_pod_at: '2026-11-18T12:30:00.000Z',
  completed_this_month: 6,
  upcoming_count: 2,
  monthly_target: 8,
  score: 75,
  is_inactive: false,
  engagement_status_key: 'ACTIVE',
  engagement_status_label: 'Active',
  ...over,
});

export const hostDetail = (over: Record<string, unknown> = {}) => ({
  ...hostRow({ name: 'Ravi Kumar', email: 'ravi@example.com', last_pod_at: '2026-10-01T12:30:00.000Z' }),
  club_id: 'club-1',
  club_name: 'Sunrise Tennis Club',
  days_since_last_pod: 52,
  completed_this_month: 2,
  upcoming_count: 0,
  score: 25,
  is_inactive: true,
  inactivity_days: 14,
  engagement_status_key: 'NOT_CONTACTED',
  engagement_status_label: 'Not Contacted',
  engagement_note: null,
  engagement_updated_at: null,
  statuses: [
    { key: 'NOT_CONTACTED', label: 'Not Contacted', is_active: true },
    { key: 'CONTACTED', label: 'Contacted', is_active: true },
    { key: 'PARKED', label: 'Parked', is_active: false },
  ],
  score_history: [{ period: '2026-10', completed: 4, target: 8, score: 50 }],
  ...over,
});
