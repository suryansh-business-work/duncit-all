import { fireEvent, screen } from '@testing-library/react-native';

import { ClubCard } from '@/components/home/ClubCard';
import { renderWithProviders } from '@/utils/test-utils';

const club = (over: Record<string, unknown> = {}) =>
  ({
    id: 'c1',
    club_id: 'cl-1',
    club_name: 'Clay Club',
    club_description: 'We make pots',
    club_feature_images_and_videos: [{ url: 'https://img/a.jpg', type: 'IMAGE' }],
    locality: 'Gomti Nagar',
    followers_count: 12,
    is_verified: true,
    category_id: 'cat1',
    ...over,
  }) as never;

const pod = {
  id: 'p1',
  pod_id: 'pod-1',
  pod_title: 'Pottery Sunday',
  pod_date_time: '2099-01-02T10:00:00.000Z',
  pod_amount: 499,
  no_of_spots: 10,
  pod_images_and_videos: [{ url: 'https://img/pod.jpg', type: 'IMAGE' }],
} as never;

describe('ClubCard', () => {
  it("names the club's category, members and next pod, each opening its own page", () => {
    const onPress = jest.fn();
    const onOpenPod = jest.fn();
    renderWithProviders(
      <ClubCard
        club={club()}
        podCount={4}
        nextPod={pod}
        category={{ name: 'Creative' }}
        onPress={onPress}
        onOpenPod={onOpenPod}
      />,
    );
    expect(screen.getByText('Creative')).toBeOnTheScreen();
    expect(screen.getByText('Gomti Nagar · 12 Members')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Clay Club, Verified club, Gomti Nagar · 12 Members'),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('pod-card-pod-1'));
    expect(onOpenPod).toHaveBeenCalledWith(pod);
    expect(onPress).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('club-card-cl-1-pods'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('counts the pods under the description when none is coming up', () => {
    renderWithProviders(<ClubCard club={club({ is_verified: false })} />);
    expect(screen.getByText('0 pods')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-card-cl-1-pods')).toBeNull();
    expect(screen.getByLabelText('Clay Club, Gomti Nagar · 12 Members')).toBeOnTheScreen();
  });

  it('stays usable with no photo, place, members or description', () => {
    const bare = club({
      club_feature_images_and_videos: [],
      locality: '',
      followers_count: 0,
      club_description: '',
    });
    renderWithProviders(<ClubCard club={bare} nextPod={pod} />);
    // No handler given: pressing the next pod does nothing rather than crash.
    fireEvent.press(screen.getByTestId('pod-card-pod-1'));
    expect(screen.getByText('Clay Club')).toBeOnTheScreen();
    expect(screen.queryByText('We make pots')).toBeNull();
  });
});
