import { useCallback, useEffect, useMemo } from 'react';

import {
  activeCategories,
  DEFAULT_HAPPENING_NEARBY_DAYS,
  matchingFirst,
  splitPodsByPhase,
  withinHappeningNearbyWindow,
} from '@duncit/utils';

import { useLocations } from '@/hooks/useLocations';
import { useSuperCategories } from '@/hooks/useSuperCategories';
import { useAppSettingsStore } from '@/stores/app-settings.store';
import { useHomeStore, type HomeFeed } from '@/stores/home.store';
import { makeCategoryMatcher } from '@/utils/category-match';
import {
  DEFAULT_HOME_FILTERS,
  comparePods,
  matchesDate,
  matchesPrice,
  type HomeFilters,
} from '@/utils/home-filters';
import { useRefreshRegistration } from '@/components/PullToRefresh';

export type HomeCategory = HomeFeed['categories'][number];
export type HomeClub = HomeFeed['clubs'][number];
export type HomePod = HomeFeed['pods'][number];

export interface ClubWithPods {
  club: HomeClub;
  pods: HomePod[];
}

export interface VibeSub {
  id: string;
  name: string;
  icon?: string;
}
/** CATEGORY-level icon placement + size for the vibe tabber (server default when
 * null: position TOP, 40x40 — the icon-over-label look). */
export interface VibeIconLayout {
  position: 'TOP' | 'BOTTOM' | 'LEFT' | 'RIGHT';
  width: number;
  height: number;
}
export interface VibeCategory {
  id: string;
  name: string;
  icon?: string;
  iconLayout?: VibeIconLayout | null;
  subs: VibeSub[];
}

/** Structured two-row vibe filter: CATEGORY chips, each carrying its SUB chips.
 * Only categories/subs that actually have pods (directly or via a descendant)
 * in the current scope are kept — unless `showAllVibes` is on (admin toggle),
 * which keeps every category/sub (with its icon) even ones with no pods.
 *
 * Everything here is scoped to the selected Super Category. That scoping used to
 * be missing entirely: with `showAllVibes` off it was masked, because a chip
 * only survived if it had pods and the pod set was already super-scoped. Turn
 * the admin toggle ON and `isVisible` was always true, so every category from
 * EVERY super category appeared under whichever super the user had picked. */
function deriveVibeCategories(
  allChips: HomeCategory[],
  activeIds: Set<string>,
  podCategoryIds: Set<string | null | undefined>,
  showAllVibes: boolean,
  selectedSuperId: string | null,
): VibeCategory[] {
  const isActiveCategory = (c: HomeCategory) => activeIds.has(c.id);
  const parentById = new Map(allChips.map((c) => [c.id, c.parent_id ?? null]));
  const isDescendant = (childId: string, ancestorId: string) => {
    let cur: string | null | undefined = childId;
    let guard = 0;
    while (cur && guard++ < 16) {
      if (cur === ancestorId) return true;
      cur = parentById.get(cur) ?? null;
    }
    return false;
  };
  const chipHasPods = (chipId: string) => {
    for (const cid of podCategoryIds) {
      if (cid && (cid === chipId || isDescendant(cid, chipId))) return true;
    }
    return false;
  };
  const isVisible = (c: HomeCategory) => isActiveCategory(c) && (showAllVibes || chipHasPods(c.id));
  const inSuper = (chipId: string) => !selectedSuperId || isDescendant(chipId, selectedSuperId);
  const categories = matchingFirst(
    allChips
      .filter((c) => c.level === 'CATEGORY' && inSuper(c.id) && isVisible(c))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  const subsByParent = new Map<string, HomeCategory[]>();
  allChips
    .filter((c) => c.level === 'SUB' && inSuper(c.id) && isVisible(c))
    .forEach((s) => {
      const key = s.parent_id ?? '';
      const arr = subsByParent.get(key) ?? [];
      arr.push(s);
      subsByParent.set(key, arr);
    });
  subsByParent.forEach((arr) => {
    arr.sort((a, b) => a.name.localeCompare(b.name));
  });
  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    icon: c.icon ?? undefined,
    iconLayout: c.icon_layout_native ?? null,
    subs: matchingFirst(subsByParent.get(c.id) ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      icon: s.icon ?? undefined,
    })),
  }));
}

const byDateAsc = (a: HomePod, b: HomePod) =>
  new Date(a.pod_date_time || 0).getTime() - new Date(b.pod_date_time || 0).getTime();

/** Derives the home shell sections from the raw feed. A selected vibe chip keeps
 * only pods whose club sits on the same category branch — equal/ancestor/
 * descendant — so the "All {category}" chip also keeps SUB-tagged clubs. */
function deriveHome(
  data: HomeFeed | undefined,
  selectedCategoryId: string,
  selectedSuperId: string | null,
  selectedLocationId: string,
  filters: HomeFilters,
  showAllVibes: boolean,
  nearbyDays: number,
) {
  const clubs = data?.clubs ?? [];
  const allPods = data?.pods ?? [];
  const allChips = data?.categories ?? [];

  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const matchesCategory = makeCategoryMatcher(allChips);
  // Virtual pods are location-independent — keep them under the Super Category
  // regardless of the selected city (bug 10).
  const inScope = (p: HomePod) => {
    const club = clubsById.get(p.club_id);
    if (selectedSuperId && club?.super_category_id !== selectedSuperId) return false;
    const isVirtual = p.pod_mode === 'VIRTUAL';
    if (selectedLocationId && !isVirtual && p.location_id !== selectedLocationId) return false;
    return true;
  };
  const pods = allPods.filter((p) => {
    if (!inScope(p)) return false;
    const club = clubsById.get(p.club_id);
    if (!matchesCategory(club, selectedCategoryId)) return false;
    // Price/date filters from the filter sheet (bug 6).
    if (!matchesPrice(p, filters.price)) return false;
    if (!matchesDate(p.pod_date_time, filters.date)) return false;
    return true;
  });

  // Only show vibe chips for categories that actually have pods here (bug 6).
  const podCategoryIds = new Set(
    allPods.filter(inScope).map((p) => clubsById.get(p.club_id)?.category_id),
  );
  // An admin-deactivated category/sub — or one under a deactivated parent —
  // never becomes a Home chip, not even with the "show all categories" toggle
  // on (mWeb twin: useHomeData). The catalogue keeps it so pod-card labels
  // still resolve.
  const activeIds = new Set(activeCategories(allChips).map((c) => c.id));
  const categoryChips = allChips.filter((c) => activeIds.has(c.id) && podCategoryIds.has(c.id));
  const vibeCategories = deriveVibeCategories(
    allChips,
    activeIds,
    podCategoryIds,
    showAllVibes,
    selectedSuperId,
  );
  // Whether this city/scope has any pods at all (pre category/price/date filter)
  // — drives disabling the Filter + Search controls when there's nothing to act on.
  const hasContent = allPods.some(inScope);

  // Three time buckets, one pass, one clock read: a pod that is RUNNING right
  // now is neither upcoming nor previous — it belongs to the Ongoing rail, and
  // only drops into Previous Pods once its end time has passed. The rule lives
  // in @duncit/utils so mWeb's twin (useHomeData) reads exactly the same one.
  const phases = splitPodsByPhase(pods);
  const activePods = phases.upcoming;
  const ongoingPods = matchingFirst(phases.ongoing.slice().sort(byDateAsc));
  const previousPods = phases.previous.slice().sort((a, b) => byDateAsc(b, a));

  const podsByClub = new Map<string, HomePod[]>();
  activePods.forEach((p) => {
    const list = podsByClub.get(p.club_id) ?? [];
    list.push(p);
    podsByClub.set(p.club_id, list);
  });
  podsByClub.forEach((list) => {
    list.sort((a, b) => comparePods(a, b, filters.sort));
  });

  const clubsWithPods: ClubWithPods[] = clubs
    .map((club) => ({ club, pods: podsByClub.get(club.id) ?? [] }))
    .filter((entry) => entry.pods.length > 0);

  // "Happening nearby" (the rail, its count and its See all screen) reaches only
  // as far ahead as the admin's window (Pods > Pod Settings, a week by
  // default); the club sections keep every upcoming pod. mWeb twin: useHomeData.
  // Within it the member's picks lead, each half still by date.
  const nearbyPods = matchingFirst(
    withinHappeningNearbyWindow(activePods, nearbyDays).sort(byDateAsc),
  );
  const featuredPods = nearbyPods.slice(0, 10);

  // The pod card's category chip (mock: "Sports") — the pod's club's CATEGORY
  // name, resolved through the same catalogue the vibe chips use. mWeb twin:
  // useHomeData.categoryLabelOf.
  const categoryNameById = new Map<string, string>();
  (data?.categories ?? []).forEach((c) => categoryNameById.set(c.id, c.name));
  const clubCategoryNameById = new Map<string, string>();
  clubs.forEach((club) => {
    const name = club.category_id ? categoryNameById.get(club.category_id) : undefined;
    if (name) clubCategoryNameById.set(club.id, name);
  });
  const categoryLabelOf = (p: HomePod): string | null =>
    clubCategoryNameById.get(p.club_id) ?? null;
  // The same category's id and admin icon, for the picture beside that name.
  const categoryIdByClub = new Map(clubs.map((club) => [club.id, club.category_id]));
  const categoryOf = (p: HomePod) =>
    data?.categories.find((c) => c.id === categoryIdByClub.get(p.club_id)) ?? null;

  return {
    categoryChips,
    vibeCategories,
    hasContent,
    clubsWithPods,
    featuredPods,
    activePods: activePods.slice().sort(byDateAsc),
    ongoingPods,
    previousPods,
    nearbyPods,
    totalPods: nearbyPods.length,
    categoryLabelOf,
    categoryOf,
  };
}

/** Ensures the home feed is loaded and exposes its raw lists — shared by the
 * Explore (all pods), Clubs (all clubs) and Following tabs. */
export function useHomeData() {
  const data = useHomeStore((s) => s.data);
  const isLoading = useHomeStore((s) => s.isLoading);
  const fetch = useHomeStore((s) => s.fetch);
  const { selectedSuperId } = useSuperCategories();
  const { selectedId: selectedLocationId } = useLocations();

  useEffect(() => {
    fetch();
  }, [fetch]);

  const { clubs, pods } = useMemo(() => {
    const allClubs = data?.clubs ?? [];
    const byLocation = (p: { location_id?: string | null; pod_mode?: string | null }) =>
      !selectedLocationId || p.pod_mode === 'VIRTUAL' || p.location_id === selectedLocationId;
    if (!selectedSuperId) {
      return { clubs: allClubs, pods: (data?.pods ?? []).filter(byLocation) };
    }
    const matchClubIds = new Set(
      allClubs.filter((c) => c.super_category_id === selectedSuperId).map((c) => c.id),
    );
    return {
      clubs: allClubs.filter((c) => matchClubIds.has(c.id)),
      pods: (data?.pods ?? []).filter((p) => matchClubIds.has(p.club_id) && byLocation(p)),
    };
  }, [data, selectedSuperId, selectedLocationId]);
  // Stable, for the same reason `useSupport.reload` is: a fresh arrow every
  // render becomes a changing dependency in a caller's effect, and an effect
  // that refetches then loops. See the ~35,000-request incident in useSupport.

  const refetch = useCallback(() => fetch(true), [fetch]);

  useRefreshRegistration(refetch);

  return {
    isLoading,
    hasData: !!data,
    refetch,
    clubs,
    pods,
    categories: data?.categories ?? [],
  };
}

/** Fetches the home feed (auth) and returns the derived shell sections. */
export function useHomeFeed(
  selectedCategoryId: string,
  filters: HomeFilters = DEFAULT_HOME_FILTERS,
  showAllVibes = false,
) {
  const data = useHomeStore((s) => s.data);
  const isLoading = useHomeStore((s) => s.isLoading);
  const error = useHomeStore((s) => s.error);
  const fetch = useHomeStore((s) => s.fetch);
  const { selectedSuperId } = useSuperCategories();
  const { selectedId: selectedLocationId } = useLocations();
  // Read from the app-wide settings cache (useDateFormat loads it on launch);
  // the shared default stands in until it has.
  const nearbyDays =
    useAppSettingsStore((s) => s.data?.publicAppSettings?.happening_nearby_days) ??
    DEFAULT_HAPPENING_NEARBY_DAYS;

  useEffect(() => {
    fetch();
  }, [fetch]);

  const derived = useMemo(
    () =>
      deriveHome(
        data,
        selectedCategoryId,
        selectedSuperId,
        selectedLocationId,
        filters,
        showAllVibes,
        nearbyDays,
      ),
    [
      data,
      selectedCategoryId,
      selectedSuperId,
      selectedLocationId,
      filters,
      showAllVibes,
      nearbyDays,
    ],
  );

  // Stable, for the same reason `useSupport.reload` is — see the note above.
  const refetch = useCallback(() => fetch(true), [fetch]);

  useRefreshRegistration(refetch);

  return { isLoading, error, hasData: !!data, refetch, ...derived };
}
