import { fireEvent } from '@testing-library/react-native';

import { ClubPodsSchedule } from '@/components/details/club/ClubPodsSchedule';
import { renderWithProviders } from '@/utils/test-utils';

const DAY = 24 * 60 * 60 * 1000;
const pod = (id: string, startMs: number, locality: string | null = null) => ({
  id,
  pod_id: `pod-${id}`,
  pod_title: `Run ${id}`,
  pod_date_time: new Date(Date.now() + startMs).toISOString(),
  pod_end_date_time: null,
  pod_type: 'FREE',
  pod_amount: 0,
  pod_attendees: [],
  no_of_spots: 5,
  pod_images_and_videos: [],
  club_slug: 's',
  locality,
});

describe('ClubPodsSchedule', () => {
  it('hides empty groups', () => {
    const { getByText, queryByText } = renderWithProviders(
      <ClubPodsSchedule pods={[pod('u', 5 * DAY)] as never} onOpenPod={jest.fn()} />,
    );
    expect(getByText('Upcoming')).toBeOnTheScreen();
    expect(queryByText('Happening soon')).toBeNull();
    expect(queryByText('Previous')).toBeNull();
  });

  it('shows three of a group until See all is pressed, each with its area', () => {
    const pods = ['a', 'b', 'c', 'd'].map((id) => pod(id, 5 * DAY, 'Indiranagar'));
    const onOpenPod = jest.fn();
    const { getByText, queryByText, getAllByText } = renderWithProviders(
      <ClubPodsSchedule pods={pods as never} onOpenPod={onOpenPod} />,
    );
    expect(queryByText('Run d')).toBeNull();
    expect(getAllByText(/Indiranagar$/)).toHaveLength(3);
    fireEvent.press(getByText('See all'));
    expect(getByText('Run d')).toBeOnTheScreen();
    expect(queryByText('See all')).toBeNull();
    fireEvent.press(getByText('Run d'));
    expect(onOpenPod).toHaveBeenCalledWith(pods[3]);
  });

  it('shows the empty copy when there are no pods', () => {
    const { getByTestId } = renderWithProviders(
      <ClubPodsSchedule pods={[] as never} onOpenPod={jest.fn()} />,
    );
    expect(getByTestId('club-no-pods')).toBeOnTheScreen();
  });
});
