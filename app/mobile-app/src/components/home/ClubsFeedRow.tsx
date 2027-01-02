import { YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import type { ClubCardFacts } from '@duncit/utils';

import { AdCard } from '@/components/ads/AdCard';
import { ClubCard } from '@/components/home/ClubCard';
import { ClubCityCard } from '@/components/home/ClubCityCard';
import type { ClubsFeedEntry } from '@/components/home/clubs-feed';
import { SectionHeader } from '@/components/SectionHeader';
import type { HomeCategory, HomePod } from '@/hooks/useHomeFeed';

interface Props {
  entry: ClubsFeedEntry;
  /** The list's first row — it needs no section gap above it. */
  first: boolean;
  facts: ClubCardFacts<HomePod, HomeCategory>;
  onOpenCity: (locationId: string) => void;
  onOpenClub: (clubSlug?: string | null) => void;
  onOpenPod: (pod: HomePod) => void;
}

/** Renders one Clubs tab row by its kind. */
export function ClubsFeedRow({
  entry,
  first,
  facts,
  onOpenCity,
  onOpenClub,
  onOpenPod,
}: Readonly<Props>) {
  switch (entry.kind) {
    case 'city':
      return (
        <ClubCityCard group={entry.group} onPress={() => onOpenCity(entry.group.locationId)} />
      );
    case 'locality':
      // The list already leaves a card gap; the rest makes it a section gap.
      return (
        <YStack
          testID="clubs-locality-section"
          paddingTop={first ? 0 : spacing.sectionGap - spacing.cardGap}
        >
          <SectionHeader testID="clubs-locality-heading" title={entry.title} />
        </YStack>
      );
    case 'ad':
      return <AdCard ad={entry.ad} variant="banner" />;
    default:
      return (
        <ClubCard
          club={entry.club}
          podCount={facts.podCounts.get(entry.club.id) ?? 0}
          nextPod={facts.nextPods.get(entry.club.id)}
          category={facts.categories.get(entry.club.category_id ?? '')}
          onPress={() => onOpenClub(entry.club.club_id)}
          onOpenPod={onOpenPod}
        />
      );
  }
}
