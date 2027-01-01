import { fireEvent, screen, within } from '@testing-library/react-native';

import { ClubSection } from '@/components/home/ClubSection';
import { HomeClubRails } from '@/components/home/HomeClubRails';
import { PodCard } from '@/components/home/PodCard';
import { PreviousPodCard } from '@/components/home/PreviousPodCard';
import type { HomeClub, HomePod } from '@/hooks/useHomeFeed';
import { fallbackT } from '@/i18n/fallback';
import { clubImageUrl, clubMetaText } from '@/utils/club-format';
import { podCardText } from '@/utils/pod-card-text';
import { podDateLabel } from '@/utils/pod-format';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useClickstreamScroll', () => ({ useClickstreamScroll: () => jest.fn() }));

const PHOTO = [{ url: 'https://ik.imagekit.io/d/latte.jpg', type: 'IMAGE' }];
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
  locality: ' Gomti Nagar ',
} as unknown as HomePod;
const podWith = (over: Record<string, unknown>) => ({ ...pod, ...over }) as unknown as HomePod;

const club = {
  id: 'c1',
  club_id: 'aesthetic',
  club_name: 'Aesthetic Club',
  club_feature_images_and_videos: [
    { url: 'https://ik.imagekit.io/d/club.mp4', type: 'VIDEO' },
    { url: 'https://ik.imagekit.io/d/club.jpg', type: 'IMAGE' },
  ],
  locality: 'Gomti Nagar',
  followers_count: 86,
  is_verified: true,
} as unknown as HomeClub;
const bareClub = {
  id: 'c2',
  club_id: 'bare',
  club_name: 'Bare Club',
  club_feature_images_and_videos: [],
  locality: null,
} as unknown as HomeClub;
const hidden = { includeHiddenElements: true };

describe('PodCard, the ticket', () => {
  it('carries no save button — saving is on the pod details screen', () => {
    renderWithProviders(<PodCard pod={pod} />);
    expect(screen.queryByTestId('pod-card-save-p1')).toBeNull();
    expect(screen.queryByLabelText('Save pod')).toBeNull();
  });

  it('puts the category on the photo, the day and month in the date block, the time and area beside it', () => {
    const onPress = jest.fn();
    renderWithProviders(<PodCard pod={pod} categoryLabel="Art" onPress={onPress} />);
    expect(within(screen.getByTestId('pod-card-p1-photo')).getByText('Art')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-card-p1-date', hidden)).toHaveTextContent('13Dec');
    expect(screen.getByTestId('pod-card-p1-title')).toHaveTextContent('Loops & Lattes');
    expect(screen.getByTestId('pod-card-p1-when')).toHaveTextContent(/^06:00 PM · Gomti Nagar$/);
    expect(screen.getByTestId('pod-card-p1-price')).toHaveTextContent('₹499');
    expect(screen.getByTestId('pod-card-p1-spots')).toHaveTextContent(
      '1 joining now · 23 spots left',
    );
    // The whole date is still what a screen reader hears.
    expect(screen.getByTestId('pod-card-p1').props.accessibilityLabel).toContain(podDateLabel(pod));
    fireEvent.press(screen.getByTestId('pod-card-p1'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('podCardText', () => {
  it('flags the last few seats, but not on a pod that is over or has no limit', () => {
    expect(podCardText(podWith({ seats_taken: 19 }), fallbackT).fewLeft).toBe(true);
    expect(podCardText(podWith({ seats_taken: 18 }), fallbackT).fewLeft).toBe(false);
    const over = podWith({ seats_taken: 23, pod_date_time: '2020-01-01T10:00:00.000Z' });
    expect(podCardText(over, fallbackT).fewLeft).toBe(false);
    const unlimited = podCardText(podWith({ no_of_spots: 0, seats_taken: 4 }), fallbackT);
    expect(unlimited).toMatchObject({ fewLeft: false, spotsText: '4' });
  });

  it('counts a full pod as taken of total, and says one spot left in the singular', () => {
    expect(podCardText(podWith({ seats_taken: 24 }), fallbackT).spotsText).toBe('24/24');
    expect(podCardText(podWith({ seats_taken: 23 }), fallbackT).spotsText).toBe('1 spot left');
  });
});

describe('PreviousPodCard', () => {
  const past = { pod_date_time: '2020-01-05T09:00:00.000Z', pod_images_and_videos: PHOTO };

  it('says the day and who turned up, or that it is completed', () => {
    const attended = podWith({ ...past, attendance: { attended_seats: 5 } });
    const { unmount } = renderWithProviders(<PreviousPodCard pod={attended} onPress={jest.fn()} />);
    expect(screen.getByText('05 Jan · 5 Attended')).toBeOnTheScreen();
    unmount();
    renderWithProviders(<PreviousPodCard pod={podWith(past)} onPress={jest.fn()} />);
    expect(screen.getByText('05 Jan · Completed')).toBeOnTheScreen();
  });
});

describe('ClubSection', () => {
  const pods = [1, 2, 3].map((n) =>
    podWith({ id: `i${n}`, pod_id: `p${n}`, pod_images_and_videos: n === 1 ? PHOTO : [] }),
  );

  it("shows the club's name, area and members over its photo, its next two pods, and a link to the rest", () => {
    const onOpenPod = jest.fn();
    const onOpenClub = jest.fn();
    renderWithProviders(
      <ClubSection
        club={club}
        pods={pods}
        onOpenPod={onOpenPod}
        onOpenClub={onOpenClub}
        categoryLabelOf={() => 'Creative'}
        categoryIconOf={() => 'https://cdn.duncit/creative.png'}
      />,
    );
    expect(screen.getByText('Gomti Nagar · 86 Members')).toBeOnTheScreen();
    expect(screen.getByText('Creative')).toBeOnTheScreen();
    expect(screen.getAllByText('06:00 PM · ₹499')).toHaveLength(2);
    expect(screen.queryByTestId('pod-card-p3')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-card-p2'));
    expect(onOpenPod).toHaveBeenCalledWith(pods[1]);
    fireEvent.press(screen.getByRole('button', { name: 'Aesthetic Club, 1 more pod' }));
    fireEvent.press(
      screen.getByRole('button', { name: 'Aesthetic Club, Gomti Nagar · 86 Members' }),
    );
    expect(onOpenClub).toHaveBeenCalledTimes(2);
    expect(onOpenClub).toHaveBeenCalledWith(club);
  });

  it('counts the pods it leaves out, and offers no link when it names them all', () => {
    const card = (list: typeof pods) => (
      <ClubSection club={club} pods={list} onOpenPod={jest.fn()} onOpenClub={jest.fn()} />
    );
    const view = renderWithProviders(card([...pods, podWith({ id: 'i4', pod_id: 'p4' })]));
    expect(screen.getByText('2 more pods')).toBeOnTheScreen();
    view.unmount();
    renderWithProviders(card(pods.slice(0, 2)));
    expect(screen.queryByTestId(`club-section-${club.club_id}-more`)).toBeNull();
  });

  it('is just the name on the accent for a club with no photo, area, members or category', () => {
    renderWithProviders(
      <ClubSection club={bareClub} pods={[]} onOpenPod={jest.fn()} onOpenClub={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Bare Club' })).toBeOnTheScreen();
  });
});

describe('HomeClubRails', () => {
  it('is nothing at all while the feed has pods but no club to show', () => {
    renderWithProviders(
      <HomeClubRails
        clubsWithPods={[]}
        isEmpty={false}
        onOpenPod={jest.fn()}
        onOpenClub={jest.fn()}
        onSeeAll={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('home-club-rails')).toBeNull();
    expect(screen.queryByTestId('home-empty')).toBeNull();
  });
});

describe('club-format', () => {
  it('takes the first picture that is not a video, and joins only what the club has', () => {
    expect(clubImageUrl(club)).toBe('https://ik.imagekit.io/d/club.jpg');
    expect(clubImageUrl(bareClub)).toBeNull();
    expect(clubMetaText(bareClub, fallbackT)).toBe('');
    expect(clubMetaText({ ...bareClub, followers_count: 1 }, fallbackT)).toBe('1 Member');
  });
});
