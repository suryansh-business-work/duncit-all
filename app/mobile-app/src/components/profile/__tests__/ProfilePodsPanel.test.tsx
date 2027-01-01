import { fireEvent, screen } from '@testing-library/react-native';

import { ProfilePodsPanel } from '@/components/profile/ProfilePodsPanel';
import { useProfilePods } from '@/hooks/useProfilePods';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useProfilePods', () => ({ useProfilePods: jest.fn() }));
const mockOpenPod = jest.fn();
jest.mock('@/hooks/useDetailNav', () => ({ useDetailNav: () => ({ openPod: mockOpenPod }) }));
// The card's own states are covered in RequestEventCard.test.
jest.mock('@/components/event-request', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    RequestEventCard: (p: { targetType: string; targetId: string; targetName: string }) => (
      <Text testID="request-event-card">{`${p.targetType}:${p.targetId}:${p.targetName}`}</Text>
    ),
  };
});

const mockPods = useProfilePods as jest.Mock;
const HOUR = 3_600_000;
const pod = (id: string, startsIn: number, over: Record<string, unknown> = {}) => ({
  id,
  pod_id: `POD-${id}`,
  pod_title: `Pod ${id}`,
  club_slug: 'club-1',
  pod_date_time: new Date(Date.now() + startsIn * HOUR).toISOString(),
  pod_end_date_time: new Date(Date.now() + (startsIn + 2) * HOUR).toISOString(),
  pod_type: 'PAID',
  pod_amount: 500,
  no_of_spots: 10,
  seats_taken: 4,
  pod_attendees: [],
  host_names: ['Asha', 'Ravi'],
  pod_images_and_videos: [],
  place_label: 'Cafe',
  place_detail: null,
  ...over,
});
const upcoming = pod('p1', 48);
const past = pod('p0', -72);

const answer = (over: Partial<{ pods: unknown[]; isLoading: boolean; error: unknown }> = {}) =>
  mockPods.mockReturnValue({ pods: [], isLoading: false, error: undefined, ...over });

beforeEach(() => {
  mockPods.mockReset();
  mockOpenPod.mockReset();
});

describe('ProfilePodsPanel', () => {
  it('shows a skeleton while the first page loads', () => {
    answer({ isLoading: true });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" requestFromHost="Asha" />);
    expect(screen.getByTestId('profile-pods-hosted-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('request-event-card')).toBeNull();
  });

  it('shows the failure instead of the pods', () => {
    answer({ error: new Error('down') });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" requestFromHost="Asha" />);
    expect(screen.getByTestId('profile-pods-hosted-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('request-event-card')).toBeNull();
  });

  it('says a member has joined nothing, without offering a request', () => {
    answer();
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="joined" requestFromHost="Asha" />);
    expect(screen.getByTestId('profile-pods-joined-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('request-event-card')).toBeNull();
  });

  it("offers someone else's host with no pods a request, addressed to that host", () => {
    answer();
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" requestFromHost="Asha" />);
    expect(screen.getByTestId('profile-pods-hosted-empty')).toHaveTextContent(
      'No pods hosted yet.',
    );
    expect(screen.getByTestId('request-event-card')).toHaveTextContent('HOST:u1:Asha');
  });

  it('never offers a request on the owner’s own hosted tab', () => {
    answer();
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" />);
    expect(screen.getByTestId('profile-pods-hosted-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('request-event-card')).toBeNull();
  });

  it('offers it under the pods when every hosted pod is over', () => {
    answer({ pods: [past] });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" requestFromHost="Asha" />);
    expect(screen.getByTestId('pod-card-POD-p0')).toBeOnTheScreen();
    expect(screen.getByTestId('request-event-card')).toBeOnTheScreen();
  });

  it('does not offer it while a hosted pod is coming up, and opens a pod', () => {
    answer({ pods: [past, upcoming] });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" requestFromHost="Asha" />);
    expect(screen.queryByTestId('request-event-card')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-card-POD-p1'));
    expect(mockOpenPod).toHaveBeenCalledWith('club-1', 'POD-p1', 'p1');
  });

  it('shows what is coming as cards with the latest two past pods under them', () => {
    answer({ pods: [pod('old', -200), past, pod('older', -300), upcoming] });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="joined" />);
    expect(screen.getByTestId('profile-pods-pill-upcoming')).toHaveTextContent('Upcoming 1');
    expect(screen.getByTestId('profile-pods-pill-past')).toHaveTextContent('Past 3');
    expect(screen.getByTestId('pod-card-POD-p1-who')).toHaveTextContent('Hosted by Asha, Ravi');
    expect(screen.getByTestId('pod-card-POD-p1-when')).toHaveTextContent(/Cafe$/);
    expect(screen.queryByTestId('pod-card-POD-p1-bar')).toBeNull();
    expect(screen.getByTestId('pod-card-POD-p0')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-card-POD-old')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-card-POD-older')).toBeNull();

    fireEvent.press(screen.getByTestId('profile-pods-pill-past'));
    expect(screen.getByTestId('pod-card-POD-older')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-card-POD-p1')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-card-POD-older'));
    expect(mockOpenPod).toHaveBeenCalledWith('club-1', 'POD-older', 'older');
  });

  it('shows how full a hosted pod is, and only a count where seats are unlimited', () => {
    answer({
      pods: [
        upcoming,
        pod('open', 72, { no_of_spots: 0, host_names: [], pod_images_and_videos: [] }),
      ],
    });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="hosted" />);
    expect(screen.getByTestId('pod-card-POD-p1-who')).toHaveTextContent('4 of 10 seats');
    expect(screen.getByTestId('pod-card-POD-p1-bar')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-card-POD-open-who')).toHaveTextContent('4 joined');
    expect(screen.queryByTestId('pod-card-POD-open-bar')).toBeNull();
  });

  it('says when one of the two lists is empty', () => {
    answer({ pods: [upcoming] });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="joined" />);
    expect(screen.queryByTestId('profile-pods-none-upcoming')).toBeNull();
    fireEvent.press(screen.getByTestId('profile-pods-pill-past'));
    expect(screen.getByTestId('profile-pods-none-past')).toHaveTextContent('No past pods yet.');
  });

  it('names no host where the pod has none, and shows a photo or a video cover', () => {
    answer({
      pods: [
        pod('img', 24, {
          host_names: [],
          pod_images_and_videos: [{ url: 'https://ik.imagekit.io/d/a.jpg', type: 'IMAGE' }],
        }),
        pod('vid', 48, {
          pod_images_and_videos: [{ url: 'https://ik.imagekit.io/d/a.mp4', type: 'VIDEO' }],
        }),
      ],
    });
    renderWithProviders(<ProfilePodsPanel userId="u1" kind="joined" />);
    expect(screen.getByTestId('pod-card-POD-img-who')).toHaveTextContent('');
    expect(screen.getByTestId('pod-card-POD-vid')).toBeOnTheScreen();
  });
});
