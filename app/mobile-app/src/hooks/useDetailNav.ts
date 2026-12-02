import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';

import { rememberPodId } from './useDetails';

/** Shared navigation to the detail screens from any pod/club card. Uses the exact
 * slug grammar mWeb navigates with (/club/:clubSlug/pod/:podSlug and /club/:clubSlug)
 * so the web build's address bar is byte-for-byte identical to mWeb — never
 * /club/undefined/pod/undefined?podId=…. The detail screens resolve the slugs →
 * doc id via podBySlugs / clubBySlug. Slug-less (legacy) items are skipped, exactly
 * as mWeb guards its own navigate calls. */
export function useDetailNav() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return {
    // Pass the card's pod doc id when it has one: the screen is still addressed
    // by slugs (so the web URL stays mWeb's), but it skips asking for the id.
    openPod: (clubSlug?: string | null, podSlug?: string | null, podId?: string | null) => {
      if (!clubSlug || !podSlug) return;
      if (podId) rememberPodId(clubSlug, podSlug, podId);
      navigation.navigate('PodDetails', { clubSlug, podSlug });
    },
    openClub: (clubSlug?: string | null) => {
      if (clubSlug) navigation.navigate('ClubDetails', { clubSlug });
    },
    // A numeric startIndex lands the list on that pod ("See all" continues
    // after the home rail's cap); the typeof guard drops press-event args.
    openPreviousPods: (startIndex?: number) =>
      navigation.navigate(
        'PreviousPods',
        typeof startIndex === 'number' ? { initialIndex: startIndex } : undefined,
      ),
    openHappeningNearby: (startIndex?: number) =>
      navigation.navigate(
        'HappeningNearby',
        typeof startIndex === 'number' ? { initialIndex: startIndex } : undefined,
      ),
    openDiscoverNearby: () => navigation.navigate('DiscoverNearby'),
  };
}
