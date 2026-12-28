import { useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { logs } from '@duncit/logs';
import {
  autoPodModeCount,
  pushRecentStudioId,
  recentStudioEntries,
  searchStudio,
  studioMenuSections,
  studioOptionsFor,
  studioSearchEntries,
  studioSearchId,
  type PartnerStudioMode,
  type StudioOptionItem,
  type StudioSearchEntry,
} from '@duncit/utils';

import { studioOptionTarget } from '@/components/studio-options/studioOptionTarget';
import { VenueRequestsWaitingDocument } from '@/graphql/studio-menu';
import { usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useHiddenVenueFlags } from '@/hooks/useHiddenVenueOptions';
import { useTranslation } from '@/hooks/useTranslation';
import type { MenuStackRoute, RootStackParamList } from '@/navigation/types';
import { graphqlRequest } from '@/services/graphql.client';
import { getItem, setItem } from '@/services/secure-storage';
import { useAutoPodCountsStore } from '@/stores/auto-pod-counts.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Where the Studio pages opened lately are remembered on this device. */
export const STUDIO_RECENT_KEY = 'duncit.studio_recent';

/** Set to '1' once the partner hides the recent pages; they stay hidden until shown again. */
export const STUDIO_RECENT_HIDDEN_KEY = 'duncit.studio_recent_hidden';

/**
 * Everything the Studio screen draws for one studio, from the shared catalogue:
 * its groups, the search over every studio the partner holds (with the recent
 * pages while nothing is typed), the red counts, and what opening a row does.
 * The twin of mWeb's useStudioMenu.
 */
export function useStudioMenu(
  mode: PartnerStudioMode,
  roles: readonly string[],
  held: readonly PartnerStudioMode[],
  autoPods: boolean,
) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const navigate: (screen: MenuStackRoute) => void = navigation.navigate;
  const setStudioMode = useStudioModeStore((s) => s.setMode);
  const autoPodCounts = useAutoPodCountsStore((s) => s.data);
  const fetchAutoPodCounts = useAutoPodCountsStore((s) => s.fetch);
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [recentShown, setRecentShown] = useState(true);
  const [venueWaiting, setVenueWaiting] = useState(0);
  // An option whose Admin app flag is off, or that the venue owner switched off
  // on Choose features, is hidden here and in the search.
  const serverFlags = usePublicFeatureFlags();
  const hidden = useHiddenVenueFlags(roles);
  const appFlags = useMemo(() => [...(serverFlags ?? []), ...hidden], [serverFlags, hidden]);
  const items = useMemo(
    () => studioOptionsFor(mode, roles, { autoPods, appFlags }),
    [mode, roles, autoPods, appFlags],
  );
  const sections = useMemo(() => studioMenuSections(mode, items), [mode, items]);
  const entries = useMemo(
    () => studioSearchEntries(held, roles, { autoPods, appFlags, current: mode }),
    [held, roles, autoPods, appFlags, mode],
  );
  const results = useMemo(
    () => (query.trim() ? searchStudio(entries, query, t) : recentStudioEntries(entries, recent)),
    [entries, query, recent, t],
  );

  useEffect(() => {
    getItem(STUDIO_RECENT_KEY)
      .then((raw) => {
        const parsed: unknown = JSON.parse(raw ?? '[]');
        if (Array.isArray(parsed))
          setRecent(parsed.filter((id): id is string => typeof id === 'string'));
      })
      .catch((error: unknown) => logs.mobileApp.warn('useStudioMenu', 'readRecent', { error }));
    getItem(STUDIO_RECENT_HIDDEN_KEY)
      .then((raw) => setRecentShown(raw !== '1'))
      .catch((error: unknown) =>
        logs.mobileApp.warn('useStudioMenu', 'readRecentHidden', { error }),
      );
  }, []);

  const toggleRecent = () => {
    const next = !recentShown;
    setRecentShown(next);
    fireAndForget(setItem(STUDIO_RECENT_HIDDEN_KEY, next ? '0' : '1'));
  };

  useEffect(() => {
    if (autoPods) fireAndForget(fetchAutoPodCounts());
  }, [autoPods, fetchAutoPodCounts]);

  useEffect(() => {
    if (mode !== 'VENUE') return;
    graphqlRequest(VenueRequestsWaitingDocument, undefined, { auth: true })
      .then((res) =>
        setVenueWaiting(
          (res.venueSlotRequestCount ?? 0) + (res.myReceivedEventRequestCounts?.open ?? 0),
        ),
      )
      .catch((error: unknown) =>
        logs.mobileApp.warn('useStudioMenu', 'venueRequestsWaiting', { error }),
      );
  }, [mode]);

  const countFor = (item: StudioOptionItem, inMode: PartnerStudioMode | null): number => {
    if (item.badge === 'autoPods' && inMode) return autoPodModeCount(autoPodCounts, inMode);
    if (item.badge === 'venueRequests' && inMode === 'VENUE') return venueWaiting;
    return 0;
  };

  /** Opens an option: switches studio first when it belongs to another one. */
  const open = (entry: StudioSearchEntry) => {
    const next = pushRecentStudioId(recent, studioSearchId(entry));
    setRecent(next);
    fireAndForget(setItem(STUDIO_RECENT_KEY, JSON.stringify(next)));
    if (entry.mode && entry.mode !== mode) setStudioMode(entry.mode);
    const target = studioOptionTarget(entry.item);
    if (target.kind === 'route') navigate(target.route);
    else fireAndForget(Linking.openURL(target.url));
  };

  return {
    query,
    setQuery,
    sections,
    results,
    searching: query.trim() !== '',
    countFor,
    open,
    recentShown,
    toggleRecent,
  };
}
