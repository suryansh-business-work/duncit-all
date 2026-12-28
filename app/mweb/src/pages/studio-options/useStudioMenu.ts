import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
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
import { useHiddenVenueFlags } from '@duncit/venue-smart/features';
import { useStudioMode } from '../../StudioModeContext';
import { useAutoPodCounts } from '../../hooks/useAutoPodCounts';
import { usePublicFeatureFlags } from '../../hooks/useFeatureFlag';
import { useTranslation } from '../../i18n/useTranslation';
import { openPartnerPortal } from './openPartnerPortal';

/** Where the Studio pages opened lately are remembered, per browser. */
export const STUDIO_RECENT_KEY = 'mweb_studio_recent';

/** Set to '1' once the partner hides the recent pages; they stay hidden until shown again. */
export const STUDIO_RECENT_HIDDEN_KEY = 'mweb_studio_recent_hidden';

/** What waits on the venue on Workshop & Event Requests — the Partner app reads the same two counts. */
export const MWEB_VENUE_REQUESTS_WAITING = gql`
  query MwebVenueRequestsWaiting {
    venueSlotRequestCount
    myReceivedEventRequestCounts(target_type: VENUE) {
      open
    }
  }
`;

interface WaitingData {
  venueSlotRequestCount: number | null;
  myReceivedEventRequestCounts: { open: number } | null;
}

function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(STUDIO_RECENT_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    // Blocked or garbled storage: the search simply starts with no recent pages.
    return [];
  }
}

function readRecentShown(): boolean {
  try {
    return globalThis.localStorage?.getItem(STUDIO_RECENT_HIDDEN_KEY) !== '1';
  } catch {
    // Blocked storage: the recent pages show, as they do by default.
    return true;
  }
}

/**
 * Everything the Studio page draws for one studio, from the shared catalogue:
 * its groups, the search over every studio the partner holds (with the recent
 * pages while nothing is typed), the red counts, and what opening a row does.
 */
export function useStudioMenu(mode: PartnerStudioMode, roles: readonly string[], held: readonly PartnerStudioMode[], autoPods: boolean) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setMode } = useStudioMode();
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState(readRecent);
  const [recentShown, setRecentShown] = useState(readRecentShown);
  // An option whose Admin app flag is off, or that the venue owner switched off
  // on Choose features, is hidden here and in the search.
  const serverFlags = usePublicFeatureFlags();
  const hidden = useHiddenVenueFlags(roles);
  const appFlags = useMemo(() => [...(serverFlags ?? []), ...hidden], [serverFlags, hidden]);
  const items = useMemo(() => studioOptionsFor(mode, roles, { autoPods, appFlags }), [mode, roles, autoPods, appFlags]);
  const sections = useMemo(() => studioMenuSections(mode, items), [mode, items]);
  const entries = useMemo(
    () => studioSearchEntries(held, roles, { autoPods, appFlags, current: mode }),
    [held, roles, autoPods, appFlags, mode],
  );
  const results = useMemo(
    () => (query.trim() ? searchStudio(entries, query, t) : recentStudioEntries(entries, recent)),
    [entries, query, recent, t],
  );

  const { counts } = useAutoPodCounts(roles);
  const { data } = useQuery<WaitingData>(MWEB_VENUE_REQUESTS_WAITING, {
    skip: mode !== 'VENUE',
    fetchPolicy: 'cache-and-network',
    errorPolicy: 'all',
  });
  const countFor = (item: StudioOptionItem, inMode: PartnerStudioMode | null): number => {
    if (item.badge === 'autoPods' && inMode) return autoPodModeCount(counts, inMode);
    if (item.badge === 'venueRequests' && inMode === 'VENUE') {
      return (data?.venueSlotRequestCount ?? 0) + (data?.myReceivedEventRequestCounts?.open ?? 0);
    }
    return 0;
  };

  /** Opens an option: switches studio first when it belongs to another one. */
  const open = (entry: StudioSearchEntry) => {
    const next = pushRecentStudioId(recent, studioSearchId(entry));
    setRecent(next);
    try {
      globalThis.localStorage?.setItem(STUDIO_RECENT_KEY, JSON.stringify(next));
    } catch {
      // Remembering recent pages is a convenience; opening the page is what matters.
    }
    if (entry.mode && entry.mode !== mode) setMode(entry.mode);
    if (entry.item.path) navigate(entry.item.path);
    else openPartnerPortal(entry.item.portal);
  };

  const toggleRecent = () => {
    const next = !recentShown;
    setRecentShown(next);
    try {
      globalThis.localStorage?.setItem(STUDIO_RECENT_HIDDEN_KEY, next ? '0' : '1');
    } catch {
      // Not remembered: the choice still holds until the page is left.
    }
  };

  return { query, setQuery, sections, results, searching: query.trim() !== '', countFor, open, recentShown, toggleRecent };
}
