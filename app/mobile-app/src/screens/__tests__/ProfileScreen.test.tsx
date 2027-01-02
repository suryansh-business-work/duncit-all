import { ScrollView } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ProfileScreen } from '@/screens/ProfileScreen';
import { useProfile } from '@/hooks/useProfile';
import { useProfilePostUpload } from '@/hooks/useProfilePostUpload';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useProfile', () => ({ useProfile: jest.fn() }));
jest.mock('@/components/profile/post-viewer/PostViewerSheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    PostViewerSheet: ({ onDeleted }: { onDeleted: () => void }) => (
      <Pressable testID="post-viewer-deleted" onPress={onDeleted}>
        <Text>viewer</Text>
      </Pressable>
    ),
  };
});
jest.mock('@/hooks/useProfilePostUpload', () => ({ useProfilePostUpload: jest.fn() }));
// Adding an email has its own tests; the stub reports one added.
jest.mock('@/components/account/AddEmailCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    AddEmailCard: ({ onAdded }: { onAdded: () => void }) => (
      <Pressable testID="email-added" onPress={onAdded} />
    ),
  };
});
// Avatar interactions are covered in profile-avatar.test; the stub exposes an
// onChanged trigger so the header's refetch closure stays covered.
jest.mock('@/components/profile/ProfileAvatar', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    ProfileAvatar: ({ onChanged }: { onChanged?: () => void }) => (
      <Pressable testID="avatar-changed" onPress={() => onChanged?.()} />
    ),
  };
});
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockParams: { current: object | undefined } = { current: undefined };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: mockGoBack }),
  useRoute: () => ({ params: mockParams.current }),
}));

const mockedProfile = useProfile as jest.Mock;
const mockedUpload = useProfilePostUpload as jest.Mock;
const refetch = jest.fn().mockResolvedValue(undefined);
const pickAndPost = jest.fn().mockResolvedValue(undefined);

const me = {
  user_id: 'u',
  first_name: 'Sam',
  full_name: 'Sam Lee',
  email: 's@x.com',
  is_email_verified: true,
  profile_photo: null,
  bio: '',
  roles: ['HOST'],
  profile_links: [],
  followers_count: 0,
  following_count: 0,
  pet_profile: null,
};

beforeEach(() => {
  mockParams.current = undefined;
  mockNavigate.mockClear();
  mockGoBack.mockClear();
  refetch.mockClear();
  pickAndPost.mockClear();
  mockedUpload.mockReturnValue({ uploading: false, pickAndPost });
});

describe('ProfileScreen', () => {
  it('shows the skeleton while loading', () => {
    mockedProfile.mockReturnValue({ me: null, posts: [], isLoading: true, refetch });
    renderWithProviders(<ProfileScreen />);
    expect(screen.getByTestId('profile-loading')).toBeOnTheScreen();
  });

  it('renders the profile, navigates to host, and goes back', () => {
    mockedProfile.mockReturnValue({ me, posts: [], isLoading: false, refetch });
    renderWithProviders(<ProfileScreen />);
    expect(screen.getByText('Sam Lee')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('profile-host'));
    expect(mockNavigate).toHaveBeenCalledWith('HostManage');
    fireEvent.press(screen.getByTestId('profile-settings'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
    fireEvent.press(screen.getByTestId('profile-back'));
    expect(mockGoBack).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('avatar-changed'));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows the error state when the profile is missing', () => {
    mockedProfile.mockReturnValue({ me: null, posts: [], isLoading: false, refetch });
    renderWithProviders(<ProfileScreen />);
    expect(screen.getByTestId('profile-error')).toBeOnTheScreen();
  });

  it.each([
    [[], 'profile-host', 'BecomeHost'],
    [[], 'profile-venue', 'RegisterVenue'],
    [['VENUE_OWNER'], 'profile-venue', 'VenueManage'],
  ])('with roles %j, %s opens %s', (roles, shortcut, route) => {
    mockedProfile.mockReturnValue({ me: { ...me, roles }, posts: [], isLoading: false, refetch });
    renderWithProviders(<ProfileScreen />);
    fireEvent.press(screen.getByTestId(shortcut));
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('adds a Profile Post (pick + post as POST, then refetch — not a Story)', async () => {
    mockedProfile.mockReturnValue({ me, posts: [], isLoading: false, refetch });
    renderWithProviders(<ProfileScreen />);
    fireEvent.press(screen.getByTestId('profile-add-post'));
    fireEvent.press(screen.getByTestId('profile-add-post-empty'));
    await waitFor(() => expect(pickAndPost).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('refetches the profile after a post is deleted from the viewer', async () => {
    mockedProfile.mockReturnValue({
      me,
      posts: [
        {
          id: 'p1',
          image_url: 'https://i/a.jpg',
          caption: 'hi',
          likes_count: 0,
          comments_count: 0,
          created_at: '',
        },
      ] as never,
      isLoading: false,
      refetch,
    });
    renderWithProviders(<ProfileScreen />);
    fireEvent.press(screen.getByTestId('post-p1'));
    fireEvent.press(screen.getByTestId('post-viewer-deleted'));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('opens Edit profile and drops the Add post button off the posts tab', () => {
    mockedProfile.mockReturnValue({ me, posts: [], isLoading: false, refetch });
    renderWithProviders(<ProfileScreen />);
    fireEvent.press(screen.getByTestId('profile-edit'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
    expect(screen.getByTestId('profile-add-post')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('profile-tab-joined'));
    expect(screen.queryByTestId('profile-add-post')).toBeNull();
    fireEvent.press(screen.getByTestId('profile-tab-hosted'));
    expect(screen.queryByTestId('profile-no-posts')).toBeNull();
    fireEvent.press(screen.getByTestId('profile-tab-posts'));
    expect(screen.getByTestId('profile-add-post')).toBeOnTheScreen();
  });

  it('asks an unverified member to verify their email', () => {
    mockedProfile.mockReturnValue({
      me: { ...me, is_email_verified: false },
      posts: [],
      isLoading: false,
      refetch,
    });
    renderWithProviders(<ProfileScreen />);
    expect(screen.getByTestId('email-verification')).toBeOnTheScreen();
  });

  it('scrolls to the email section when Home sends the member to verify', async () => {
    mockParams.current = { verifyEmail: 'true' };
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    mockedProfile.mockReturnValue({
      me: { ...me, email: null, is_email_verified: false },
      posts: [],
      isLoading: false,
      refetch,
    });
    renderWithProviders(<ProfileScreen />);
    fireEvent(screen.getByTestId('profile-verify-anchor'), 'layout', {
      nativeEvent: { layout: { y: 512 } },
    });
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 500, animated: true }));
    fireEvent.press(screen.getByTestId('email-added'));
    expect(refetch).toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});
