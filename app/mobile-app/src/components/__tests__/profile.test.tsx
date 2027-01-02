import { fireEvent, screen } from '@testing-library/react-native';

import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { ProfilePostsGrid } from '@/components/profile/ProfilePostsGrid';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
const mockShareProfile = jest.fn();
jest.mock('@/utils/share', () => ({ shareProfile: (...a: unknown[]) => mockShareProfile(...a) }));
beforeEach(() => {
  mockNavigate.mockClear();
  mockShareProfile.mockClear();
});

// The avatar's photo/story interactions are covered in profile-avatar.test; here
// the stub surfaces its `initial` prop so the header's fallback stays asserted.
jest.mock('@/components/profile/ProfileAvatar', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return { ProfileAvatar: ({ initial }: { initial: string }) => <Text>{initial}</Text> };
});

jest.mock('@/components/profile/post-viewer/PostViewerSheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View, Text, Pressable } = require('react-native');
  return {
    PostViewerSheet: ({
      postId,
      onClose,
      onDeleted,
    }: {
      postId: string;
      onClose: () => void;
      onDeleted: () => void;
    }) => (
      <View testID="post-viewer-stub">
        <Text>{postId}</Text>
        <Pressable testID="post-viewer-close" onPress={onClose} />
        <Pressable testID="post-viewer-deleted" onPress={onDeleted} />
      </View>
    ),
  };
});

const me = {
  user_id: 'u',
  first_name: 'Sam',
  last_name: 'Lee',
  full_name: 'Sam Lee',
  email: 's@x.com',
  is_email_verified: true,
  profile_photo: null,
  bio: 'hi there',
  roles: ['HOST'],
  profile_links: [{ label: 'Site', url: 'https://x.com' }],
  followers_count: 3,
  following_count: 5,
  pet_profile: {
    name: 'Rex',
    species: 'Dog',
    breed: 'Lab',
    age: 2,
    photo_url: null,
    bio: 'good boy',
  },
};

const header = (over: object = {}, onEdit = jest.fn()) =>
  renderWithProviders(
    <ProfileHeader me={{ ...me, ...over } as never} postsCount={7} onEdit={onEdit} />,
  );

describe('ProfileHeader', () => {
  it('shows the counts, name, verified tick, roles and bio', () => {
    header();
    expect(screen.getByTestId('profile-posts')).toHaveTextContent(/7\s*Posts/);
    expect(screen.getByTestId('profile-followers')).toHaveTextContent(/3\s*Followers/);
    expect(screen.getByTestId('profile-following')).toHaveTextContent(/5\s*Following/);
    expect(screen.getByText('Sam Lee')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-verified').props['aria-label']).toBe('Email verified');
    expect(screen.getByTestId('profile-roles')).toHaveTextContent('Host');
    expect(screen.getByText('hi there')).toBeOnTheScreen();
  });

  it('does not print the USER role every member has', () => {
    header({ roles: ['USER'] });
    expect(screen.queryByTestId('profile-roles')).toBeNull();
  });

  it('leaves out the tick, roles and bio when there are none', () => {
    header({ is_email_verified: false, roles: [], bio: null });
    expect(screen.queryByTestId('profile-verified')).toBeNull();
    expect(screen.queryByTestId('profile-roles')).toBeNull();
    expect(screen.queryByText('hi there')).toBeNull();
  });

  it('falls back to a default initial and name', () => {
    header({ first_name: null, full_name: null });
    expect(screen.getByText('U')).toBeOnTheScreen();
    expect(screen.getByText('User')).toBeOnTheScreen();
  });

  it('opens the follow lists from the follower/following counts, not from posts', () => {
    header();
    fireEvent.press(screen.getByTestId('profile-posts'));
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('profile-followers'));
    expect(mockNavigate).toHaveBeenCalledWith('Follow', { userId: 'u', tab: 'followers' });
    fireEvent.press(screen.getByTestId('profile-following'));
    expect(mockNavigate).toHaveBeenCalledWith('Follow', { userId: 'u', tab: 'following' });
  });

  it('edits the profile', () => {
    const onEdit = jest.fn();
    header({}, onEdit);
    fireEvent.press(screen.getByTestId('profile-edit'));
    expect(onEdit).toHaveBeenCalled();
  });

  it('shares the profile with the full name', () => {
    header();
    fireEvent.press(screen.getByTestId('profile-share'));
    // No handle yet → the share link falls back to the user id.
    expect(mockShareProfile).toHaveBeenCalledWith('u', 'Sam Lee', undefined);
  });

  it('shares the profile, falling back to a default name', () => {
    header({ full_name: null, username: 'sam.lee' });
    fireEvent.press(screen.getByTestId('profile-share'));
    // The handle rides along so the link is /u/<handle>.
    expect(mockShareProfile).toHaveBeenCalledWith('u', 'Profile', 'sam.lee');
  });
});

const post = (id: string, over: object = {}) => ({
  id,
  image_url: 'http://x/i.jpg',
  caption: 'hi',
  likes_count: 24,
  comments_count: 0,
  created_at: '',
  ...over,
});

describe('ProfilePostsGrid', () => {
  it('opens the post viewer, closes it, and reports deletions', () => {
    const onChanged = jest.fn();
    const { rerender } = renderWithProviders(
      <ProfilePostsGrid posts={[post('p1')] as never} meId="u" onChanged={onChanged} />,
    );
    fireEvent.press(screen.getByTestId('post-p1'));
    expect(screen.getByTestId('post-viewer-stub')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('post-viewer-close'));
    expect(screen.queryByTestId('post-viewer-stub')).toBeNull();

    fireEvent.press(screen.getByTestId('post-p1'));
    fireEvent.press(screen.getByTestId('post-viewer-deleted'));
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByTestId('post-viewer-stub')).toBeNull();

    rerender(<ProfilePostsGrid posts={[] as never} />);
    expect(screen.getByTestId('profile-no-posts')).toBeOnTheScreen();
  });

  it('shows likes on every tile and comments only when there are some', () => {
    renderWithProviders(
      <ProfilePostsGrid
        posts={[post('p1'), post('p2', { comments_count: 3, image_url: null })] as never}
      />,
    );
    expect(screen.getByTestId('post-p1-like-count')).toHaveTextContent('24');
    expect(screen.queryByTestId('post-p1-comment-count')).toBeNull();
    expect(screen.getByTestId('post-p2-comment-count')).toHaveTextContent('3');
  });

  it('closes the viewer after a deletion even with nothing to refresh', () => {
    renderWithProviders(<ProfilePostsGrid posts={[post('p1')] as never} />);
    fireEvent.press(screen.getByTestId('post-p1'));
    fireEvent.press(screen.getByTestId('post-viewer-deleted'));
    expect(screen.queryByTestId('post-viewer-stub')).toBeNull();
  });

  it('offers the first post on an empty grid, and waits while uploading', () => {
    const onAddPost = jest.fn();
    const { rerender } = renderWithProviders(
      <ProfilePostsGrid posts={[] as never} onAddPost={onAddPost} />,
    );
    fireEvent.press(screen.getByTestId('profile-add-post-empty'));
    expect(onAddPost).toHaveBeenCalledTimes(1);

    rerender(<ProfilePostsGrid posts={[] as never} onAddPost={onAddPost} uploading />);
    fireEvent.press(screen.getByTestId('profile-add-post-empty'));
    expect(onAddPost).toHaveBeenCalledTimes(1);
  });
});
