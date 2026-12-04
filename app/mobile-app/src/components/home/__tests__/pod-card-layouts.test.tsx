import { fireEvent, screen, within } from '@testing-library/react-native';

import { ClubSection } from '@/components/home/ClubSection';
import { PodCard } from '@/components/home/PodCard';
import { PodCardRowInfo } from '@/components/home/PodCardRowInfo';
import type { HomeClub, HomePod } from '@/hooks/useHomeFeed';
import { podDateLabel } from '@/utils/pod-format';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useClickstreamScroll', () => ({ useClickstreamScroll: () => jest.fn() }));

const pod = {
  id: 'pod1',
  pod_id: 'p1',
  pod_title: 'Loops & Lattes',
  club_id: 'club1',
  club_slug: 'aesthetic',
  no_of_spots: 24,
  seats_taken: 1,
  pod_amount: 499,
  pod_type: 'PAID',
  pod_date_time: '2099-12-13T12:30:00.000Z',
  pod_images_and_videos: [],
  host_names: ['Nayela Akbar'],
  place_label: '',
  place_detail: '',
} as unknown as HomePod;
const FULL_DATE = podDateLabel(pod);

describe('PodCard on a list', () => {
  it('carries no save button in either layout — saving is on the pod details screen', () => {
    const { unmount } = renderWithProviders(<PodCard pod={pod} />);
    expect(screen.queryByTestId('pod-card-save-p1')).toBeNull();
    expect(screen.queryByLabelText('Save pod')).toBeNull();
    unmount();
    renderWithProviders(<PodCard pod={pod} layout="row" width={340} />);
    expect(screen.queryByTestId('pod-card-save-p1')).toBeNull();
  });

  it('shows the whole date over a stacked card photo', () => {
    renderWithProviders(<PodCard pod={pod} categoryLabel="Art" />);
    const photo = within(screen.getByTestId('pod-card-p1-photo'));
    expect(photo.getByText(FULL_DATE)).toBeOnTheScreen();
    expect(photo.getByText('Art')).toBeOnTheScreen();
  });

  it('gives a row card the whole date as a line beside the photo, which carries only the category', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <PodCard
        pod={pod}
        layout="row"
        width={340}
        categoryLabel="Art"
        showPlace={false}
        onPress={onPress}
      />,
    );
    expect(screen.getByTestId('pod-card-p1-date')).toHaveTextContent(FULL_DATE);
    const photo = within(screen.getByTestId('pod-card-p1-photo'));
    expect(photo.getByText('Art')).toBeOnTheScreen();
    expect(photo.queryByText(FULL_DATE)).toBeNull();
    expect(screen.getByTestId('pod-card-p1-title')).toHaveTextContent('Loops & Lattes');
    expect(screen.getByTestId('pod-card-p1-price')).toHaveTextContent('₹499');
    expect(screen.getByText('Hosted by Nayela Akbar')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-card-p1-photo')).toHaveStyle({
      width: Math.round((340 - 16) * 0.42),
    });
    fireEvent.press(screen.getByTestId('pod-card-p1'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('leaves the host line out of a row card for a pod with no host names', () => {
    renderWithProviders(
      <PodCard
        pod={{ ...pod, host_names: undefined } as unknown as HomePod}
        layout="row"
        width={340}
      />,
    );
    expect(screen.queryByText(/Hosted by/)).toBeNull();
  });
});

describe('PodCardRowInfo', () => {
  it('shows an over pod as Completed, with no joining line and no host line', () => {
    renderWithProviders(
      <PodCardRowInfo
        title="Jam"
        price="₹10"
        dateText="4 Nov 2026 · 07:00 PM"
        joiningText=""
        spotsText="Completed"
        expired
        subText=""
        testIDPrefix="row"
      />,
    );
    expect(screen.getByTestId('row-date')).toHaveTextContent('4 Nov 2026 · 07:00 PM');
    expect(screen.getByTestId('row-spots')).toHaveTextContent('Completed');
    expect(screen.queryByText(/joining/)).toBeNull();
  });
});

describe('ClubSection', () => {
  it('lays its pods out as row cards a screen across, with no save button', () => {
    const club = {
      id: 'c1',
      club_id: 'aesthetic',
      club_name: 'Aesthetic Club',
      locality: null,
    } as unknown as HomeClub;
    renderWithProviders(
      <ClubSection club={club} pods={[pod]} onOpenPod={jest.fn()} onOpenClub={jest.fn()} />,
    );
    expect(screen.getByTestId('pod-card-p1-date')).toHaveTextContent(FULL_DATE);
    expect(screen.queryByTestId('pod-card-save-p1')).toBeNull();
  });
});
