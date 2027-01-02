import { screen } from '@testing-library/react-native';

import { ClubStudioChangeRequests } from '@/components/change-requests/ClubStudioChangeRequests';
import { EMPTY_STUDIO_FIGURES, type StudioPod } from '@/components/studio/studio-pods';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/usePodChangeRequests', () => ({
  usePodChangeRequests: () => ({
    board: {
      mine: [],
      incoming: [],
      penalties: { venue_penalty: 0, host_penalty: 0, club_admin_penalty: 0 },
    },
    busy: false,
    feedback: null,
    file: jest.fn(),
  }),
}));
jest.mock('@/components/change-requests/RequestChangeSheet', () => ({
  RequestChangeSheet: () => null,
}));

const pod: StudioPod = {
  id: 'p1',
  pod_title: 'Sunset Jam',
  pod_date_time: '2099-01-02T12:00:00.000Z',
  pod_amount: 400,
  pod_type: 'PAID',
  no_of_spots: 10,
  attendee_count: 6,
  pod_attendees: ['u1', 'u2'],
  host_names: ['Asha'],
  owner_name: 'Smashers',
  bucket: 'UPCOMING',
  is_test: false,
  pod_image_url: 'https://cdn/jam.jpg',
  attendance: { attended_seats: 5, booked_seats: 6, recorded: true },
};

const show = (rows: StudioPod[]) =>
  renderWithProviders(
    <ClubStudioChangeRequests
      state={{
        pods: rows,
        figures: { ...EMPTY_STUDIO_FIGURES, total: rows.length },
        isLoading: false,
        hasError: false,
        refetch: jest.fn(),
      }}
    />,
  );

describe("Club Studio's Your Pods", () => {
  it('draws each pod in its own card with its cover and the door count', () => {
    show([pod]);

    expect(screen.getByTestId('club-studio-pods-card-p1')).toHaveTextContent(/Sunset Jam/);
    expect(screen.getByTestId('club-studio-pods-row-p1-thumb')).toBeOnTheScreen();
    expect(screen.getByTestId('club-studio-pods-row-p1-attended')).toHaveTextContent(/5 \/ 6/);
    expect(screen.getByTestId('club-studio-pods-row-p1-spots')).toHaveTextContent(/6 \/ 10/);
    expect(screen.getByTestId('club-studio-pods-row-p1-people')).toHaveTextContent(/2/);
  });

  it('says the door was never marked and still holds the cover space', () => {
    show([
      {
        ...pod,
        pod_image_url: null,
        attendance: { attended_seats: 0, booked_seats: 6, recorded: false },
      },
    ]);

    expect(screen.getByTestId('club-studio-pods-row-p1-attended')).toHaveTextContent(/Not marked/);
    expect(screen.getByTestId('club-studio-pods-row-p1-thumb')).toBeOnTheScreen();
  });
});
