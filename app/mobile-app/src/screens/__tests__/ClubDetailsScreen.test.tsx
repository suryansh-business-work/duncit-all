import { act, fireEvent, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

import { ClubDetailsScreen } from '@/screens/ClubDetailsScreen';
import { useClubDetails } from '@/hooks/useDetails';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRememberPodId = jest.fn();
jest.mock('@/hooks/useDetails', () => ({
  useClubDetails: jest.fn(),
  rememberPodId: (...args: unknown[]) => mockRememberPodId(...args),
  useResolvedClubId: (p: { clubId?: string }) => p?.clubId ?? '',
}));

const mockClubToggle = jest.fn().mockResolvedValue(undefined);
let mockFollowing = false;
jest.mock('@/hooks/useFollow', () => ({
  useClubFollow: () => ({ following: mockFollowing, busy: false, toggle: mockClubToggle }),
}));

// The chat card has its own spec; here it only has to be this club's room,
// joined through the club follow.
jest.mock('@/components/chat-preview/ChatPreviewCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    ChatPreviewCard: ({
      kind,
      id,
      onOpen,
      onJoinClub,
    }: {
      kind: string;
      id: string;
      onOpen: () => void;
      onJoinClub: () => void;
    }) => (
      <>
        <Text testID="chat-preview-stub" onPress={onOpen}>{`${kind}:${id}`}</Text>
        <Text testID="chat-preview-stub-join" onPress={onJoinClub}>
          join
        </Text>
      </>
    ),
  };
});

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: mockGoBack, navigate: mockNavigate }),
  useRoute: () => ({ params: { clubId: 'c1', title: 'Runners' } }),
}));

const mockedClub = useClubDetails as jest.Mock;

const club = {
  id: 'c1',
  club_id: 'cl-1',
  club_name: 'Runners',
  club_description: 'We run',
  club_feature_images_and_videos: [],
  club_moments: [],
  club_whats_app_community_link: null,
  club_whats_app_group_link: null,
  matched_venues_count: 1,
  matched_venues: [
    {
      id: 'v1',
      venue_name: 'Turf Arena',
      venue_type: 'Turf',
      cover_image_url: '',
      address_line1: 'Plot 4',
      address_line2: null,
      locality: 'Andheri',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      postal_code: '400053',
      lat: 19.12,
      lng: 72.85,
    },
  ],
  followers_count: 42,
  category_id: null,
  who_we_are: [],
  what_we_do: [],
  perks: [],
  values: [],
  faqs: [],
  hosts: [],
  club_admins: [],
};

const pod = {
  id: 'p1',
  pod_id: 'pod-1',
  pod_title: 'Morning Run',
  pod_date_time: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
  pod_type: 'FREE',
  pod_amount: 0,
  pod_attendees: [],
  no_of_spots: 10,
  host_names: [],
  pod_images_and_videos: [],
  club_id: 'c1',
  club_slug: 's',
  place_label: null,
  place_detail: null,
};

const SHARE_URL = 'https://duncit.com/s/club1';

beforeEach(() => {
  mockGoBack.mockClear();
  mockNavigate.mockClear();
  mockFollowing = false;
  // The body's own fetches: the club's stories and ratings (both keyed by
  // clubId), and the tracked share link.
  (graphqlRequest as jest.Mock).mockImplementation((_doc: unknown, vars: object) =>
    Promise.resolve(
      'target' in vars ? { shareLink: { url: SHARE_URL } } : { clubStories: [], clubRatings: [] },
    ),
  );
});

describe('ClubDetailsScreen', () => {
  it('shows the spinner while loading', () => {
    mockedClub.mockReturnValue({ club: null, pods: [], members: [], isLoading: true });
    renderWithProviders(<ClubDetailsScreen />);
    expect(screen.getByTestId('club-details-loading')).toBeOnTheScreen();
  });

  it('renders the club, its pod, and opens a pod', () => {
    mockedClub.mockReturnValue({
      club,
      pods: [{ ...pod, pod_attendees: ['m1'] }],
      members: [{ user_id: 'm1', full_name: 'Asha', profile_photo: null }],
      followingUserIds: [],
      categoryCrumbs: ['Sports', 'Racquet', 'Badminton'],
      followingInitially: false,
      isLoading: false,
    });
    renderWithProviders(<ClubDetailsScreen />);
    expect(screen.getByText('Runners')).toBeOnTheScreen();
    expect(screen.getByText('Morning Run')).toBeOnTheScreen();
    // The club's full Super › Category › Sub category renders as a breadcrumb.
    expect(screen.getByTestId('category-breadcrumb')).toHaveTextContent(
      'Sports › Racquet › Badminton',
    );
    // The follower-count "Total Members" card and stat row were removed on
    // purpose — who is in the club is answered by Club Members instead.
    expect(screen.queryByTestId('club-total-members')).toBeNull();
    expect(screen.queryByText('42')).toBeNull();
    expect(screen.getByTestId('club-members')).toBeOnTheScreen();
    expect(screen.getByText('1 member')).toBeOnTheScreen();
    expect(screen.getByText('Meets at 1 venue')).toBeOnTheScreen();
    // The club's linked venues render, and open the venue screen.
    expect(screen.getByTestId('club-venues')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('club-venue-details-v1'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueDetails', { venueId: 'v1' });
    fireEvent.press(screen.getByTestId('club-follow'));
    expect(mockClubToggle).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('pod-card-pod-1'));
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 's', podSlug: 'pod-1' });
    // The card's doc id is remembered so the pod screen skips the slug lookup.
    expect(mockRememberPodId).toHaveBeenCalledWith('s', 'pod-1', 'p1');
    // Members rail → full profile (B4-12).
    fireEvent.press(screen.getByTestId('attendees-avatar-group'));
    fireEvent.press(screen.getByTestId('attendee-row-m1'));
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'm1' });
    fireEvent.press(screen.getByTestId('detail-back')); // DetailHero onBack
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('keeps room under the last card for the floating join bar', () => {
    mockedClub.mockReturnValue({
      club,
      pods: [],
      members: [],
      followingUserIds: [],
      categoryCrumbs: [],
      followingInitially: false,
      isLoading: false,
    });
    renderWithProviders(<ClubDetailsScreen />);
    fireEvent(screen.getByTestId('club-bottom-bar'), 'layout', {
      nativeEvent: { layout: { height: 88 } },
    });
    expect(screen.getByTestId('club-bar-room')).toHaveStyle({ height: 112 });
  });

  it('ends with the club’s chat: it opens the club room, and joining follows the club', () => {
    mockedClub.mockReturnValue({
      club,
      pods: [],
      members: [],
      followingUserIds: [],
      categoryCrumbs: [],
      followingInitially: false,
      isLoading: false,
    });
    renderWithProviders(<ClubDetailsScreen />);
    expect(screen.getByTestId('chat-preview-stub')).toHaveTextContent('CLUB:c1');
    fireEvent.press(screen.getByTestId('chat-preview-stub'));
    expect(mockNavigate).toHaveBeenCalledWith('ChatRoom', { clubId: 'c1', title: 'Runners' });
    fireEvent.press(screen.getByTestId('chat-preview-stub-join'));
    expect(mockClubToggle).toHaveBeenCalled();
  });

  it('offers the club chat from the bottom bar once joined', () => {
    mockFollowing = true;
    mockedClub.mockReturnValue({
      club,
      pods: [],
      members: [],
      followingUserIds: [],
      categoryCrumbs: [],
      followingInitially: true,
      isLoading: false,
    });
    renderWithProviders(<ClubDetailsScreen />);
    expect(screen.getByTestId('club-follow')).toHaveTextContent(/Joined/);
    fireEvent.press(screen.getByTestId('club-hero-chat'));
    expect(mockNavigate).toHaveBeenCalledWith('ChatRoom', { clubId: 'c1', title: 'Runners' });
  });

  it('share button shares the tracked club link', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction' } as never);
    mockedClub.mockReturnValue({
      club,
      pods: [],
      members: [],
      followingUserIds: [],
      categoryCrumbs: [],
      followingInitially: false,
      isLoading: false,
    });
    renderWithProviders(<ClubDetailsScreen />);
    fireEvent.press(screen.getByTestId('hb-share'));
    await act(async () => {});
    expect(shareSpy).toHaveBeenCalledWith({
      title: 'Runners',
      message: `Runners — ${SHARE_URL}`,
      url: SHARE_URL,
    });
    shareSpy.mockRestore();
  });

  it('shows the unavailable state and goes back', () => {
    mockedClub.mockReturnValue({ club: null, pods: [], members: [], isLoading: false });
    renderWithProviders(<ClubDetailsScreen />);
    expect(screen.getByTestId('club-details-error')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Go back'));
    expect(mockGoBack).toHaveBeenCalled();
  });
});
