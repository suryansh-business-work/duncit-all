import { renderHook } from '@testing-library/react-native';

import { useLocations } from '@/hooks/useLocations';
import { useSuperCategories } from '@/hooks/useSuperCategories';
import { useHomeData, useHomeFeed } from '@/hooks/useHomeFeed';
import { useAppSettingsStore } from '@/stores/app-settings.store';

const mockHomeState: { data: unknown; isLoading: boolean; fetch: jest.Mock } = {
  data: undefined,
  isLoading: false,
  fetch: jest.fn(),
};
jest.mock('@/stores/home.store', () => ({
  useHomeStore: (selector: (s: unknown) => unknown) => selector(mockHomeState),
}));
jest.mock('@/hooks/useSuperCategories', () => ({
  useSuperCategories: jest.fn(() => ({ selectedSuperId: null })),
}));
jest.mock('@/hooks/useLocations', () => ({ useLocations: jest.fn(() => ({ selectedId: '' })) }));
const mockedSuper = useSuperCategories as jest.Mock;
const mockedLoc = useLocations as jest.Mock;

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const past = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();

const pod = (id: string, clubId: string, date: string, end: string | null = null) =>
  ({
    id,
    pod_id: `p-${id}`,
    pod_title: `Pod ${id}`,
    pod_date_time: date,
    pod_end_date_time: end,
    pod_type: 'FREE',
    pod_amount: 0,
    no_of_spots: 4,
    host_names: [],
    pod_images_and_videos: [],
    club_id: clubId,
    club_slug: 's',
    place_label: null,
    place_detail: null,
  }) as never;

beforeEach(() => {
  mockedSuper.mockReturnValue({ selectedSuperId: null });
  mockedLoc.mockReturnValue({ selectedId: '' });
  mockHomeState.data = {
    clubs: [
      {
        id: 'c1',
        club_id: 'cl1',
        club_name: 'C1',
        club_description: '',
        club_feature_images_and_videos: [],
        category_id: 'cat1',
        super_category_id: null,
      },
    ],
    pods: [pod('1', 'c1', future(2)), pod('2', 'c1', future(1))],
    categories: [{ id: 'cat1', name: 'Cat', slug: 'cat', level: 'CATEGORY', parent_id: null }],
  };
});

describe('useHomeFeed', () => {
  it('derives clubs-with-pods, featured pods (soonest first) and chips', () => {
    const { result } = renderHook(() => useHomeFeed(''));
    expect(result.current.clubsWithPods).toHaveLength(1);
    expect(result.current.featuredPods[0]?.id).toBe('2'); // earlier date first
    expect(result.current.categoryChips).toHaveLength(1);
    expect(result.current.totalPods).toBe(2);
  });

  it("names a pod's category from its club, and says when it has none", () => {
    const { categoryOf, categoryLabelOf } = renderHook(() => useHomeFeed('')).result.current;
    expect(categoryOf(pod('1', 'c1', future(2)))?.id).toBe('cat1');
    expect(categoryLabelOf(pod('1', 'c1', future(2)))).toBe('Cat');
    expect(categoryOf(pod('9', 'gone', future(2)))).toBeNull();
    expect(categoryLabelOf(pod('9', 'gone', future(2)))).toBeNull();
  });

  it('filters by the selected vibe category', () => {
    expect(renderHook(() => useHomeFeed('cat1')).result.current.totalPods).toBe(2);
    expect(renderHook(() => useHomeFeed('other')).result.current.clubsWithPods).toHaveLength(0);
  });

  it('hides vibe chips for categories that have no pods (bug 6)', () => {
    mockHomeState.data = {
      ...(mockHomeState.data as Record<string, unknown>),
      categories: [
        { id: 'cat1', name: 'Has pods', slug: 'c1', level: 'CATEGORY', parent_id: null },
        { id: 'cat2', name: 'No pods', slug: 'c2', level: 'CATEGORY', parent_id: null },
      ],
    };
    const { result } = renderHook(() => useHomeFeed(''));
    expect(result.current.categoryChips.map((c) => c.id)).toEqual(['cat1']);
  });

  it('shows every vibe category + sub (even with no pods) when showAllVibes is on', () => {
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: null }],
      pods: [pod('1', 'c1', future(1))], // only cat1 has a pod
      categories: [
        {
          id: 'cat1',
          name: 'Has pods',
          slug: 'c1',
          icon: '🎵',
          level: 'CATEGORY',
          parent_id: null,
        },
        { id: 'cat2', name: 'No pods', slug: 'c2', level: 'CATEGORY', parent_id: null },
        { id: 'sub1', name: 'Empty sub', slug: 's1', level: 'SUB', parent_id: 'cat2' },
      ],
    } as never;
    const filters = { price: 'ALL', date: 'ALL', sort: 'DATE_ASC' } as const;
    // Default (off): only the pod-bearing category shows.
    const onlyWithPods = renderHook(() => useHomeFeed('', filters, false)).result.current;
    expect(onlyWithPods.vibeCategories.map((c) => c.id)).toEqual(['cat1']);
    // On: every category shows, and the empty category carries its empty sub.
    const all = renderHook(() => useHomeFeed('', filters, true)).result.current;
    expect(all.vibeCategories.map((c) => c.id)).toEqual(['cat1', 'cat2']);
    expect(all.vibeCategories.find((c) => c.id === 'cat2')?.subs.map((s) => s.id)).toEqual([
      'sub1',
    ]);
  });

  // showAllVibes turns off the has-pods test, which was the ONLY thing keeping
  // other super categories' chips off screen — so switching it on used to show
  // every category in the catalogue under whichever super the user picked.
  it('keeps showAllVibes inside the selected super category', () => {
    mockedSuper.mockReturnValue({ selectedSuperId: 'sup-sports' });
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: 'sup-sports' }],
      pods: [pod('1', 'c1', future(1))],
      categories: [
        { id: 'sup-sports', name: 'Sports', slug: 'sp', level: 'SUPER', parent_id: null },
        { id: 'sup-pets', name: 'Pets', slug: 'pt', level: 'SUPER', parent_id: null },
        { id: 'cat1', name: 'Badminton', slug: 'c1', level: 'CATEGORY', parent_id: 'sup-sports' },
        { id: 'cat2', name: 'Dog walks', slug: 'c2', level: 'CATEGORY', parent_id: 'sup-pets' },
        { id: 'sub1', name: 'Singles', slug: 's1', level: 'SUB', parent_id: 'cat1' },
        { id: 'sub2', name: 'Puppies', slug: 's2', level: 'SUB', parent_id: 'cat2' },
      ],
    } as never;
    const filters = { price: 'ALL', date: 'ALL', sort: 'DATE_ASC' } as const;
    const all = renderHook(() => useHomeFeed('', filters, true)).result.current;
    expect(all.vibeCategories.map((c) => c.id)).toEqual(['cat1']);
    expect(all.vibeCategories[0]?.subs.map((s) => s.id)).toEqual(['sub1']);
  });

  it('builds two-row vibe categories (sorted, with pod-bearing subcategories)', () => {
    mockHomeState.data = {
      clubs: [
        { id: 'c1', category_id: 'sub1', super_category_id: null },
        { id: 'c2', category_id: 'sub2', super_category_id: null },
        { id: 'c3', category_id: 'cat2', super_category_id: null },
        { id: 'c4', category_id: 'sub3', super_category_id: null }, // orphan sub (no parent)
        { id: 'c5', category_id: null, super_category_id: null }, // no category at all
      ],
      pods: [
        pod('1', 'c1', future(1)),
        pod('2', 'c2', future(1)),
        pod('3', 'c3', future(1)),
        pod('4', 'c4', future(1)),
        pod('5', 'c5', future(1)),
      ],
      categories: [
        {
          id: 'cat1',
          name: 'Music',
          slug: 'music',
          icon: '🎵',
          level: 'CATEGORY',
          parent_id: null,
          icon_layout_native: { position: 'LEFT', width: 60, height: 30 },
        },
        { id: 'cat2', name: 'Arts', slug: 'arts', level: 'CATEGORY', parent_id: null },
        { id: 'sub1', name: 'Jazz', slug: 'jazz', icon: '🎷', level: 'SUB', parent_id: 'cat1' },
        { id: 'sub2', name: 'Blues', slug: 'blues', level: 'SUB', parent_id: 'cat1' },
        { id: 'sub3', name: 'Orphan', slug: 'orphan', level: 'SUB', parent_id: null },
      ],
    } as never;
    const { result } = renderHook(() => useHomeFeed(''));
    // Icons + native icon layout thread through onto categories (layout is null
    // when the category has none); subs carry only their icon.
    expect(result.current.vibeCategories).toEqual([
      { id: 'cat2', name: 'Arts', iconLayout: null, subs: [] },
      {
        id: 'cat1',
        name: 'Music',
        icon: '🎵',
        iconLayout: { position: 'LEFT', width: 60, height: 30 },
        subs: [
          { id: 'sub2', name: 'Blues' },
          { id: 'sub1', name: 'Jazz', icon: '🎷' },
        ],
      },
    ]);
  });

  it('filters out pods when a super-category or location is selected', () => {
    mockedSuper.mockReturnValue({ selectedSuperId: 'super-x' });
    expect(renderHook(() => useHomeFeed('')).result.current.totalPods).toBe(0);

    mockedSuper.mockReturnValue({ selectedSuperId: null });
    mockedLoc.mockReturnValue({ selectedId: 'loc-y' });
    expect(renderHook(() => useHomeFeed('')).result.current.totalPods).toBe(0);
    expect(renderHook(() => useHomeData()).result.current.pods).toHaveLength(0);
  });

  it('keeps virtual pods on the home feed despite a location filter', () => {
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: null }],
      pods: [
        {
          id: '1',
          club_id: 'c1',
          pod_date_time: future(1),
          location_id: 'other',
          pod_mode: 'PHYSICAL',
        },
        {
          id: '2',
          club_id: 'c1',
          pod_date_time: future(1),
          location_id: null,
          pod_mode: 'VIRTUAL',
        },
      ],
      categories: [],
    } as never;
    mockedLoc.mockReturnValue({ selectedId: 'loc-y' });
    const { result } = renderHook(() => useHomeFeed(''));
    expect(result.current.featuredPods.map((p) => p.id)).toEqual(['2']);
  });

  it('moves past-date pods out of the active feed into previousPods (bug 8)', () => {
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: null }],
      pods: [pod('up', 'c1', future(1)), pod('old', 'c1', past(2)), pod('older', 'c1', past(5))],
      categories: [],
    } as never;
    const { result } = renderHook(() => useHomeFeed(''));
    expect(result.current.featuredPods.map((p) => p.id)).toEqual(['up']);
    expect(result.current.totalPods).toBe(1);
    // Newest-first ordering of the previous pods.
    expect(result.current.previousPods.map((p) => p.id)).toEqual(['old', 'older']);
  });

  // A pod that is RUNNING is in neither of the two rails Home used to have: it
  // can no longer be joined, so it leaves the upcoming feed, but calling it
  // "previous" while it still has an hour to run is what this bucket fixes.
  it('keeps a running pod on its own ongoing rail until its end time passes', () => {
    const running = pod('now', 'c1', hours(-1), hours(1));
    const finished = pod('done', 'c1', hours(-3), hours(-1));
    // No end set: the shared 4h live tail decides, so this one is still running.
    const tailing = pod('tail', 'c1', hours(-2));
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: null }],
      pods: [running, finished, tailing, pod('up', 'c1', future(1))],
      categories: [],
    } as never;
    const { result } = renderHook(() => useHomeFeed(''));
    expect(result.current.ongoingPods.map((p) => p.id)).toEqual(['tail', 'now']);
    expect(result.current.previousPods.map((p) => p.id)).toEqual(['done']);
    expect(result.current.activePods.map((p) => p.id)).toEqual(['up']);
    // A running pod is not counted as something still joinable nearby.
    expect(result.current.totalPods).toBe(1);
  });
});

it('keeps Happening nearby to the admin window, a week until the setting loads', () => {
  mockHomeState.data = {
    clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: null }],
    pods: [pod('soon', 'c1', future(2)), pod('later', 'c1', future(10))],
    categories: [],
  } as never;
  const weekHook = renderHook(() => useHomeFeed(''));
  const week = weekHook.result.current;
  expect(week.nearbyPods.map((p) => p.id)).toEqual(['soon']);
  expect(week.featuredPods.map((p) => p.id)).toEqual(['soon']);
  expect(week.totalPods).toBe(1);
  // The club section still lists the pod beyond the window.
  expect(week.activePods.map((p) => p.id)).toEqual(['soon', 'later']);
  // Unmounted first, so the settings update below reaches no mounted hook.
  weekHook.unmount();

  useAppSettingsStore.setState({
    data: { publicAppSettings: { happening_nearby_days: 14 } } as never,
  });
  try {
    const fortnightHook = renderHook(() => useHomeFeed(''));
    const fortnight = fortnightHook.result.current;
    expect(fortnight.nearbyPods.map((p) => p.id)).toEqual(['soon', 'later']);
    expect(fortnight.totalPods).toBe(2);
    fortnightHook.unmount();
  } finally {
    useAppSettingsStore.setState({ data: undefined });
  }
});

describe('useHomeFeed filters (bug 6)', () => {
  beforeEach(() => {
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'cat1', super_category_id: null }],
      pods: [
        {
          id: 'free',
          club_id: 'c1',
          pod_type: 'FREE',
          pod_amount: 0,
          pod_date_time: future(2),
          location_id: null,
        },
        {
          id: 'paid',
          club_id: 'c1',
          pod_type: 'PAID',
          pod_amount: 500,
          pod_date_time: future(1),
          location_id: null,
        },
      ],
      categories: [],
    } as never;
  });

  it('keeps only pods matching the selected price', () => {
    const { result } = renderHook(() =>
      useHomeFeed('', { price: 'FREE', date: 'ALL', sort: 'DATE_ASC' }),
    );
    expect(result.current.featuredPods.map((p) => p.id)).toEqual(['free']);
  });

  it('orders each club row by the selected sort', () => {
    const { result } = renderHook(() =>
      useHomeFeed('', { price: 'ALL', date: 'ALL', sort: 'PRICE_DESC' }),
    );
    expect(result.current.clubsWithPods[0]?.pods.map((p) => p.id)).toEqual(['paid', 'free']);
  });

  it('drops everything when the date window excludes all pods', () => {
    const { result } = renderHook(() =>
      useHomeFeed('', { price: 'ALL', date: 'TODAY', sort: 'DATE_ASC' }),
    );
    expect(result.current.totalPods).toBe(0);
  });
});

describe('useHomeData', () => {
  it('exposes the raw lists', () => {
    const { result } = renderHook(() => useHomeData());
    expect(result.current.clubs).toHaveLength(1);
    expect(result.current.pods).toHaveLength(2);
    expect(result.current.hasData).toBe(true);
  });

  it('handles an undefined feed (empty derivations)', () => {
    mockHomeState.data = undefined;
    expect(renderHook(() => useHomeFeed('')).result.current.clubsWithPods).toHaveLength(0);
    const { result } = renderHook(() => useHomeData());
    expect(result.current.hasData).toBe(false);
    expect(result.current.clubs).toHaveLength(0);
  });

  it('narrows clubs + pods to the super-category and location but keeps virtual pods', () => {
    mockHomeState.data = {
      clubs: [
        { id: 'c1', super_category_id: 's1' },
        { id: 'c2', super_category_id: 's2' },
      ],
      pods: [
        { id: '1', club_id: 'c1', location_id: 'l1', pod_mode: 'PHYSICAL' },
        { id: '2', club_id: 'c2', location_id: 'l1', pod_mode: 'PHYSICAL' },
        { id: '3', club_id: 'c1', location_id: 'l2', pod_mode: 'PHYSICAL' },
        { id: '4', club_id: 'c1', location_id: null, pod_mode: 'VIRTUAL' },
      ],
      categories: [],
    } as never;
    mockedSuper.mockReturnValue({ selectedSuperId: 's1' });
    mockedLoc.mockReturnValue({ selectedId: 'l1' });
    const { result } = renderHook(() => useHomeData());
    expect(result.current.clubs.map((c) => c.id)).toEqual(['c1']);
    // p1 matches the city, p3 is a different city (dropped), p4 is virtual (kept).
    expect(result.current.pods.map((p) => p.id)).toEqual(['1', '4']);
  });

  it('forwards forced refetches from both home hooks', () => {
    renderHook(() => useHomeData()).result.current.refetch();
    renderHook(() => useHomeFeed('')).result.current.refetch();
    expect(mockHomeState.fetch).toHaveBeenCalledWith(true);
  });

  it('coalesces an absent pod list to empty under a super-category filter', () => {
    mockHomeState.data = {
      clubs: [{ id: 'c1', super_category_id: 's1' }],
      categories: [],
    } as never;
    mockedSuper.mockReturnValue({ selectedSuperId: 's1' });
    const { result } = renderHook(() => useHomeData());
    expect(result.current.pods).toEqual([]);
  });
});

describe('deriveHome edge cases', () => {
  it('skips clubs with no pods and treats missing pod dates as epoch zero', () => {
    mockHomeState.data = {
      clubs: [
        { id: 'c1', category_id: 'cat1', super_category_id: null },
        { id: 'c2', category_id: 'cat1', super_category_id: null },
      ],
      pods: [
        { id: '1', club_id: 'c1', pod_date_time: null, location_id: null },
        { id: '2', club_id: 'c1', pod_date_time: '', location_id: null },
      ],
      categories: [],
    } as never;
    const { result } = renderHook(() => useHomeFeed(''));
    expect(result.current.clubsWithPods).toHaveLength(1); // c2 has no pods → dropped
    // Dateless pods cannot be placed in the Happening nearby window…
    expect(result.current.featuredPods).toHaveLength(0);
    // …but the club feed still sorts them, as epoch 0.
    expect(result.current.activePods).toHaveLength(2);
  });
});

describe('sign-up interests', () => {
  const mine = (id: string, date: string, marked: boolean, end: string | null = null) =>
    ({
      ...(pod(id, 'c1', date, end) as Record<string, unknown>),
      matches_interests: marked,
    }) as never;
  const chip = (
    id: string,
    name: string,
    level: string,
    parent: string | null,
    marked: boolean,
  ) => ({
    id,
    name,
    slug: id,
    level,
    parent_id: parent,
    matches_interests: marked,
  });
  const ids = (list: { id: string }[]) => list.map((item) => item.id);

  it('leads the rails and the category tiles with the picks, each half as before', () => {
    mockHomeState.data = {
      clubs: [{ id: 'c1', category_id: 'jazz', super_category_id: null }],
      pods: [
        mine('soon', hours(2), false),
        mine('mine-later', hours(30), true),
        mine('mine-soon', hours(20), true),
        mine('running', hours(-2), false, hours(5)),
        mine('mine-running', hours(-1), true, hours(5)),
      ],
      categories: [
        chip('arts', 'Arts', 'CATEGORY', null, false),
        chip('music', 'Music', 'CATEGORY', null, true),
        chip('blues', 'Blues', 'SUB', 'music', false),
        chip('jazz', 'Jazz', 'SUB', 'music', true),
      ],
    } as never;
    const { result } = renderHook(() => useHomeFeed('', undefined, true));

    expect(ids(result.current.nearbyPods)).toEqual(['mine-soon', 'mine-later', 'soon']);
    expect(ids(result.current.featuredPods)).toEqual(['mine-soon', 'mine-later', 'soon']);
    expect(ids(result.current.ongoingPods)).toEqual(['mine-running', 'running']);
    expect(ids(result.current.vibeCategories)).toEqual(['music', 'arts']);
    expect(ids(result.current.vibeCategories[0]!.subs)).toEqual(['jazz', 'blues']);
  });
});
