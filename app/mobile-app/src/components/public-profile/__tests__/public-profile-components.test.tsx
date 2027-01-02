import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { PublicProfileBadges, PublicProfileHeader } from '@/components/public-profile';
import { renderWithProviders } from '@/utils/test-utils';
import type { PublicProfileUser, UserBadge } from '@/hooks/usePublicProfile';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
beforeEach(() => mockNavigate.mockClear());

const user = (over: Record<string, unknown> = {}): PublicProfileUser =>
  ({
    user_id: 'u1',
    username: 'riya1',
    full_name: 'Riya Sharma',
    first_name: 'Riya',
    last_name: 'Sharma',
    profile_photo: null,
    bio: 'Pod lover',
    city: 'Pune',
    zone: 'Kothrud',
    followers_count: 12,
    following_count: 7,
    ...over,
  }) as unknown as PublicProfileUser;

const badge = (over: Record<string, unknown> = {}): UserBadge =>
  ({
    id: 'ub1',
    awarded_at: '2026-06-01T00:00:00Z',
    awarded_reason: 'Hosted 5 pods',
    badge: { id: 'b1', title: 'Star Host', description: 'Five pods', image_url: null },
    ...over,
  }) as unknown as UserBadge;

describe('PublicProfileHeader', () => {
  it('shows the post count, not as a button, only when the server gives it', () => {
    const { rerender } = renderWithProviders(
      <PublicProfileHeader user={user({ posts_count: 12 })} />,
    );
    expect(screen.getByTestId('public-posts')).toHaveProp('aria-label', '12 Posts');
    expect(screen.getByTestId('public-posts').props.role).toBeUndefined();
    rerender(<PublicProfileHeader user={user()} />);
    expect(screen.queryByTestId('public-posts')).toBeNull();
  });

  it('renders name, location and bio', () => {
    renderWithProviders(<PublicProfileHeader user={user()} />);
    expect(screen.getByText('Riya Sharma')).toBeOnTheScreen();
    expect(screen.getByText('Kothrud, Pune')).toBeOnTheScreen();
    expect(screen.getByText('Pod lover')).toBeOnTheScreen();
  });

  it('labels the counts and holds what the viewer can do on the same card', () => {
    renderWithProviders(
      <PublicProfileHeader user={user()}>
        <Text testID="profile-action">act</Text>
      </PublicProfileHeader>,
    );
    expect(screen.getByText('Followers')).toBeOnTheScreen();
    expect(screen.getByText('Following')).toBeOnTheScreen();
    expect(screen.getByTestId('public-followers')).toHaveProp('aria-label', '12 Followers');
    expect(screen.getByTestId('profile-action')).toBeOnTheScreen();
  });

  it('renders a photo and falls back when name/location/bio are empty', () => {
    renderWithProviders(
      <PublicProfileHeader
        user={user({
          profile_photo: 'http://i',
          full_name: null,
          city: null,
          zone: null,
          bio: null,
        })}
      />,
    );
    expect(screen.getByText('Duncit user')).toBeOnTheScreen();
  });

  it('opens the follow lists from the counts and shows the @handle (bug 9)', () => {
    renderWithProviders(<PublicProfileHeader user={user()} />);
    expect(screen.getByText('@riya1')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('public-followers'));
    expect(mockNavigate).toHaveBeenCalledWith('Follow', { userId: 'u1', tab: 'followers' });
    fireEvent.press(screen.getByTestId('public-following'));
    expect(mockNavigate).toHaveBeenCalledWith('Follow', { userId: 'u1', tab: 'following' });
  });
});

const unfold = () => fireEvent.press(screen.getByTestId('public-profile-badges-toggle'));

describe('PublicProfileBadges', () => {
  it('folds to one row with the unlocked count until tapped', () => {
    renderWithProviders(<PublicProfileBadges badges={[badge()]} />);
    expect(screen.getByText('1 unlocked')).toBeOnTheScreen();
    expect(screen.queryByTestId('badge-ub1')).toBeNull();
    unfold();
    expect(screen.getByTestId('badge-ub1')).toBeOnTheScreen();
    unfold();
    expect(screen.queryByTestId('badge-ub1')).toBeNull();
  });

  it('renders nothing when there are no badges', () => {
    renderWithProviders(<PublicProfileBadges badges={[]} />);
    expect(screen.queryByTestId('public-profile-badges')).toBeNull();
  });

  it('lists badges and opens/closes the details sheet', () => {
    renderWithProviders(<PublicProfileBadges badges={[badge()]} />);
    expect(screen.getByTestId('public-profile-badges')).toBeOnTheScreen();
    unfold();
    fireEvent.press(screen.getByTestId('badge-ub1'));
    expect(screen.getByTestId('badge-sheet')).toBeOnTheScreen();
    expect(screen.getByText('Five pods')).toBeOnTheScreen();
    // The header X closes it...
    fireEvent.press(screen.getByTestId('badge-sheet-close'));
    expect(screen.queryByTestId('badge-sheet')).toBeNull();
    // ...and so does the footer's own Close.
    fireEvent.press(screen.getByTestId('badge-ub1'));
    fireEvent.press(screen.getByTestId('badge-sheet-done'));
    expect(screen.queryByTestId('badge-sheet')).toBeNull();
  });

  it('renders a badge image, no-description/no-date badge, and closes via backdrop', () => {
    renderWithProviders(
      <PublicProfileBadges
        badges={[
          badge({
            id: 'ub2',
            awarded_at: null,
            badge: { id: 'b2', title: 'Pro', description: null, image_url: 'http://img' },
          }),
        ]}
      />,
    );
    unfold();
    fireEvent.press(screen.getByTestId('badge-ub2'));
    expect(screen.getByTestId('badge-sheet')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('badge-sheet-backdrop'));
  });
});
