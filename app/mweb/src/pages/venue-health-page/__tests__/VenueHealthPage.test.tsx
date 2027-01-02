import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import VenueHealthPage from '../VenueHealthPage';
import { MY_VENUE_HEALTH } from '../../../components/health/queries';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';

// The breakdown has its own suite.
vi.mock('../../../components/health/HealthBreakdown', () => ({
  default: () => <div data-testid="breakdown" />,
}));

const mocks = [
  {
    request: { query: MY_VENUE_HEALTH, variables: { venue_id: 'v1' } },
    result: {
      data: {
        myVenueHealth: {
          __typename: 'HealthScore',
          subject_type: 'VENUE',
          subject_id: 'v1',
          subject_label: 'Hall',
          base_score: 80,
          delta_sum: 0,
          total_score: 80,
          band: 'GREEN',
          adjustments: [],
        },
      },
    },
  },
];

describe('VenueHealthPage', () => {
  it('shows the meter and the breakdown for the venue, rising on entry', async () => {
    render(
      <MockedProvider mocks={mocks}>
        <MemoryRouter initialEntries={['/venues/v1/health']}>
          <Routes>
            <Route path="/venues/:venueId/health" element={<VenueHealthPage />} />
          </Routes>
        </MemoryRouter>
      </MockedProvider>,
    );
    const meter = await screen.findByTestId('venue-health-page-meter');
    expect(isAnimated(meter)).toBe(true);
    expect(screen.getByTestId('breakdown')).toBeInTheDocument();
  });
});
