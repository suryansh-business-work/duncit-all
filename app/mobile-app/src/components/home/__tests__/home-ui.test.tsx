import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { HomeFilterButton } from '@/components/home/HomeFilterButton';
import { HomeVibeChips } from '@/components/home/HomeVibeChips';
import { OngoingPodsRail } from '@/components/home/OngoingPodsRail';
import { PodCard } from '@/components/home/PodCard';
import { PreviousPodsRail } from '@/components/home/PreviousPodsRail';
import type { HomePod, VibeCategory } from '@/hooks/useHomeFeed';
import { renderWithProviders } from '@/utils/test-utils';

const categories: VibeCategory[] = [
  { id: 'c1', name: 'Music', icon: '🎵', subs: [{ id: 's1', name: 'Jazz' }] },
  { id: 'c2', name: 'Sports', icon: 'https://cdn.duncit/sport.png', subs: [] },
  {
    id: 'c3',
    name: 'Art',
    icon: 'https://cdn.duncit/art.png',
    iconLayout: { position: 'LEFT', width: 60, height: 30 },
    subs: [],
  },
];

const pod = {
  id: 'pod1',
  pod_id: 'p1',
  pod_title: 'Sunset Jam',
  club_id: 'club1',
  club_slug: 'jam',
  no_of_spots: 8,
  pod_amount: 0,
  pod_type: 'FREE',
  pod_date_time: '2026-06-07T18:30:00.000Z',
  pod_images_and_videos: [],
  host_names: [],
  place_label: 'Cafe',
  place_detail: 'MG Road',
} as unknown as HomePod;

describe('HomeVibeChips', () => {
  it('selects a chip on press', () => {
    const onSelect = jest.fn();
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="" onSelect={onSelect} />,
    );
    fireEvent.press(screen.getByTestId('vibe-chip-c1'));
    expect(onSelect).toHaveBeenCalledWith('c1');
  });

  it('deselects when the active chip is pressed again', () => {
    const onSelect = jest.fn();
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="c1" onSelect={onSelect} />,
    );
    fireEvent.press(screen.getByTestId('vibe-chip-c1'));
    expect(onSelect).toHaveBeenCalledWith('');
  });

  it('clears the category filter via the All chip', () => {
    const onSelect = jest.fn();
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="c1" onSelect={onSelect} />,
    );
    fireEvent.press(screen.getByTestId('vibe-chip-all'));
    expect(onSelect).toHaveBeenCalledWith('');
  });

  it('renders nothing when there are no categories', () => {
    renderWithProviders(<HomeVibeChips categories={[]} selectedId="" onSelect={jest.fn()} />);
    expect(screen.queryByTestId('vibe-chip-all')).toBeNull();
  });

  it('hides the sub row for a selected category with no subcategories', () => {
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="c2" onSelect={jest.fn()} />,
    );
    expect(screen.queryByTestId('vibe-sub-all-c2')).toBeNull();
  });

  it('shows the selected category subcategory row and selects a sub', () => {
    const onSelect = jest.fn();
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="c1" onSelect={onSelect} />,
    );
    // Second row appears for the active category (c1 has subs).
    expect(screen.getByTestId('vibe-sub-all-c1')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('vibe-sub-s1'));
    expect(onSelect).toHaveBeenCalledWith('s1');
  });

  it('keeps the sub row open when a sub is selected and returns to the category', () => {
    const onSelect = jest.fn();
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="s1" onSelect={onSelect} />,
    );
    // The parent category chip is highlighted via its sub selection.
    fireEvent.press(screen.getByTestId('vibe-sub-s1'));
    expect(onSelect).toHaveBeenCalledWith('c1');
    // "All <category>" returns to the broad category filter.
    fireEvent.press(screen.getByTestId('vibe-sub-all-c1'));
    expect(onSelect).toHaveBeenCalledWith('c1');
    // Pressing the parent category chip while a sub is active selects the category.
    fireEvent.press(screen.getByTestId('vibe-chip-c1'));
    expect(onSelect).toHaveBeenCalledWith('c1');
  });

  it('renders a header action even with no categories', () => {
    renderWithProviders(
      <HomeVibeChips
        categories={[]}
        selectedId=""
        onSelect={jest.fn()}
        action={<Text>ACT</Text>}
      />,
    );
    expect(screen.getByText('ACT')).toBeOnTheScreen();
    expect(screen.queryByTestId('vibe-chip-all')).toBeNull();
  });

  it('renders each tab icon: emoji, image thumbnail and the All fallback', () => {
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="" onSelect={jest.fn()} />,
    );
    // Emoji icon → text; http icon → image thumbnail.
    expect(screen.getByTestId('vibe-chip-c1-emoji')).toBeOnTheScreen();
    expect(screen.getByTestId('vibe-chip-c2-image')).toBeOnTheScreen();
    // The "All" tab has no icon → MaterialIcons fallback (no emoji/image nodes).
    expect(screen.queryByTestId('vibe-chip-all-emoji')).toBeNull();
    expect(screen.queryByTestId('vibe-chip-all-image')).toBeNull();
  });

  it('renders the admin-managed All-tab icon as an image when provided', () => {
    renderWithProviders(
      <HomeVibeChips
        categories={categories}
        selectedId=""
        onSelect={jest.fn()}
        allIcon="https://cdn.duncit/all.png"
      />,
    );
    expect(screen.getByTestId('vibe-chip-all-image')).toBeOnTheScreen();
  });

  it('draws a category picture at the tile size, whatever icon layout the category carries', () => {
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="" onSelect={jest.fn()} />,
    );
    // c3's custom 60x30 layout no longer stretches the tile: the picture is the tile's 56px.
    expect(screen.getByTestId('vibe-chip-c3-image').props.style).toMatchObject({
      width: 56,
      height: 56,
    });
    // c2 has no layout → the same size.
    expect(screen.getByTestId('vibe-chip-c2-image').props.style).toMatchObject({
      width: 56,
      height: 56,
    });
  });
});

describe('PodCard', () => {
  it('renders the title, place and a free price', () => {
    renderWithProviders(<PodCard pod={pod} />);
    expect(screen.getByTestId('pod-card-p1')).toBeOnTheScreen();
    expect(screen.getByText('Sunset Jam')).toBeOnTheScreen();
    expect(screen.getByText(/ · Cafe · MG Road$/)).toBeOnTheScreen();
    expect(screen.getByText('Free')).toBeOnTheScreen();
  });

  const paidPod = (over: Record<string, unknown>) =>
    ({ ...pod, pod_type: 'PAID', pod_amount: 250, seats_taken: 7, ...over }) as unknown as HomePod;

  const PAST = '2020-01-05T09:00:00.000Z';

  it('says who attended and Completed, in place of who is joining and the spots, once the pod is over', () => {
    renderWithProviders(
      <PodCard pod={paidPod({ pod_date_time: PAST, attendance: { attended_seats: 5 } })} />,
    );
    expect(screen.getByText('5 Attended · Completed')).toBeOnTheScreen();
    expect(screen.queryByText(/joining now/)).toBeNull();
    expect(screen.queryByText(/spot left/)).toBeNull();
    expect(screen.getByTestId('pod-card-p1').props.accessibilityLabel).toContain('Completed');
  });

  it('counts attendance, not bookings: nobody scanned in shows only Completed', () => {
    renderWithProviders(
      <PodCard pod={paidPod({ pod_date_time: PAST, attendance: { attended_seats: 0 } })} />,
    );
    expect(screen.getByText('Completed')).toBeOnTheScreen();
    expect(screen.queryByText(/Attended/)).toBeNull();
  });

  it('shows only Completed for an over pod whose query did not ask for attendance', () => {
    renderWithProviders(<PodCard pod={paidPod({ pod_date_time: PAST })} />);
    expect(screen.getByText('Completed')).toBeOnTheScreen();
  });

  it('is completed once the host-set end has passed, even inside the default four-hour tail', () => {
    const now = Date.now();
    renderWithProviders(
      <PodCard
        pod={paidPod({
          pod_date_time: new Date(now - 60 * 60 * 1000).toISOString(),
          pod_end_date_time: new Date(now - 30 * 60 * 1000).toISOString(),
          attendance: { attended_seats: 2 },
        })}
      />,
    );
    expect(screen.getByText('2 Attended · Completed')).toBeOnTheScreen();
  });

  it('keeps who is joining and the spots while a started pod is still ongoing, even with scans', () => {
    const start = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    renderWithProviders(
      <PodCard pod={paidPod({ pod_date_time: start, attendance: { attended_seats: 3 } })} />,
    );
    expect(screen.getByText(/7 joining now/)).toBeOnTheScreen();
    expect(screen.queryByText(/Completed/)).toBeNull();
  });
});

describe('HomeFilterButton', () => {
  it('fires onPress and shows the active-filter badge', () => {
    const onPress = jest.fn();
    renderWithProviders(<HomeFilterButton count={2} onPress={onPress} />);
    expect(screen.getByTestId('home-filter-badge')).toBeOnTheScreen();
    expect(screen.getByText('2')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('home-filter-button'));
    expect(onPress).toHaveBeenCalled();
  });

  it('omits the badge when no filters are active (count defaults to 0)', () => {
    renderWithProviders(<HomeFilterButton onPress={jest.fn()} />);
    expect(screen.queryByTestId('home-filter-badge')).toBeNull();
  });

  it('does not fire onPress or show a badge when disabled', () => {
    const onPress = jest.fn();
    renderWithProviders(<HomeFilterButton count={3} disabled onPress={onPress} />);
    expect(screen.queryByTestId('home-filter-badge')).toBeNull();
    fireEvent.press(screen.getByTestId('home-filter-button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('PreviousPodsRail', () => {
  it('renders nothing when there are no previous pods', () => {
    renderWithProviders(
      <PreviousPodsRail pods={[]} filtered={false} onSeeAll={jest.fn()} onOpenPod={jest.fn()} />,
    );
    expect(screen.queryByTestId('previous-pods-see-all')).toBeNull();
  });

  it('lists previous pods and fires see-all + pod-open', () => {
    const onSeeAll = jest.fn();
    const onOpenPod = jest.fn();
    renderWithProviders(
      <PreviousPodsRail pods={[pod]} filtered={false} onSeeAll={onSeeAll} onOpenPod={onOpenPod} />,
    );
    expect(screen.getByText('Previous Pods')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('previous-pods-see-all'));
    expect(onSeeAll).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('pod-card-p1'));
    expect(onOpenPod).toHaveBeenCalled();
  });
});

describe('OngoingPodsRail', () => {
  it('renders nothing when no pod is running', () => {
    renderWithProviders(<OngoingPodsRail pods={[]} onOpenPod={jest.fn()} />);
    expect(screen.queryByTestId('ongoing-pods-rail')).toBeNull();
  });

  // No See-all here on purpose: the band is bounded by the pods’ own end
  // times, so the only action a card offers is opening the pod.
  it('lists running pods and opens one', () => {
    const onOpenPod = jest.fn();
    renderWithProviders(<OngoingPodsRail pods={[pod]} onOpenPod={onOpenPod} />);
    expect(screen.getByText('Live now')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-card-p1'));
    expect(onOpenPod).toHaveBeenCalledWith(pod);
  });

  const live = { ...pod, seats_taken: 3 } as unknown as HomePod;

  it('says when it ends and who joined, with its photo; the spots when neither is known', () => {
    const start = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    renderWithProviders(
      <OngoingPodsRail
        pods={[
          {
            ...live,
            pod_date_time: start,
            pod_end_date_time: '2099-06-07T14:30:00.000Z',
            pod_images_and_videos: [{ url: 'https://ik.imagekit.io/d/live.jpg', type: 'IMAGE' }],
          } as unknown as HomePod,
          { ...live, id: 'pod2', pod_id: 'p2', seats_taken: 0, pod_date_time: start },
        ]}
        onOpenPod={jest.fn()}
      />,
    );
    expect(screen.getByText(/^Ends \d.* · 3 joining now$/)).toBeOnTheScreen();
    expect(screen.getByText('8 spots left')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-card-p1').props.accessibilityLabel).toContain('Live now');
  });
});
