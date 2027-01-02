import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import ClubPodsSection from '../ClubPodsSection';

const h = vi.hoisted(() => ({ useQuery: vi.fn() }));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: h.useQuery,
}));

vi.mock('@duncit/pod-change-requests', async (orig) => ({
  ...(await orig<object>()),
  useRequestPodChange: () => ({ open: vi.fn(), dialog: null }),
}));

const pod = {
  id: 'p1',
  pod_slug: 'sunset-jam',
  pod_title: 'Sunset Jam',
  pod_date_time: '2099-08-01T10:00:00.000Z',
  pod_end_date_time: null,
  pod_amount: 499,
  pod_type: 'PAID',
  no_of_spots: 10,
  attendee_count: 6,
  pod_attendees: ['u1'],
  host_names: ['Asha'],
  owner_id: 'c1',
  owner_name: 'Smashers',
  bucket: 'UPCOMING',
  is_active: true,
  is_test: false,
  completed_at: null,
  cancelled_at: null,
  created_at: '2099-07-01T10:00:00.000Z',
  pod_image_url: null,
  attendance: { attended_seats: 4, booked_seats: 6, recorded: true },
};

beforeEach(() => {
  h.useQuery.mockReturnValue({
    data: { studioPods: [pod] },
    loading: false,
    error: undefined,
    refetch: vi.fn(),
  });
});

/** Club Studio's "Your Pods": one card per pod, with its cover and door count. */
describe('ClubPodsSection', () => {
  it('draws each pod in its own card with what came through the door', () => {
    render(<ClubPodsSection />);

    expect(screen.getByTestId('studio-pods-card')).toHaveTextContent('Sunset Jam');
    expect(screen.getByTestId('studio-pods-row-p1-attended')).toHaveTextContent('4 / 6');
    expect(screen.getByTestId('studio-pods-row-p1-thumb')).toBeInTheDocument();
    // The section has no card of its own around the cards.
    expect(screen.getByTestId('studio-pods')).not.toHaveClass('MuiCard-root');
  });
});
