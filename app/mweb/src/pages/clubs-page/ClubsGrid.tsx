import { Box } from '@mui/material';
import type { ClubCardFacts } from '@duncit/utils';
import ClubListCard from './ClubListCard';
import AdCard from '../../components/ads/AdCard';
import { interleaveAds, isAdEntry } from '../../components/ads/AdSlot';
import { useActiveAds } from '../../components/ads/useActiveAds';
import type { CardPod } from '../../utils/cardTypes';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

const AD_EVERY_CLUBS = 6;

/** 1 / 2 / 3 columns — shared with the city cards so both lists line up. */
export const CLUBS_GRID_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
  gap: 1.5,
} as const;

interface ClubsGridProps {
  clubs: any[];
  facts: ClubCardFacts<CardPod, { id: string; name: string; icon?: string | null }>;
  onOpen: (club: any) => void;
  onOpenPod: (pod: CardPod) => void;
}

/** The Clubs listing grid with a full-row sponsored banner woven in after
 * every 6 clubs (CLUB_LIST inventory; none → clubs only). */
export default function ClubsGrid({ clubs, facts, onOpen, onOpenPod }: Readonly<ClubsGridProps>) {
  const { ads } = useActiveAds('CLUB_LIST');
  return (
    <Box data-testid="clubs-grid" sx={{ ...CLUBS_GRID_SX, ...RISE_CHILDREN_SX }}>
      {interleaveAds(clubs, ads, AD_EVERY_CLUBS).map((entry) => {
        if (isAdEntry(entry)) {
          return (
            <Box key={entry.__ad.id} sx={{ gridColumn: '1 / -1' }}>
              <AdCard ad={entry.__ad} />
            </Box>
          );
        }
        const club = entry;
        return (
          <ClubListCard
            key={club.id}
            club={club}
            podCount={facts.podCounts.get(club.id) ?? 0}
            nextPod={facts.nextPods.get(club.id)}
            category={facts.categories.get(club.category_id)}
            onOpen={() => onOpen(club)}
            onOpenPod={onOpenPod}
          />
        );
      })}
    </Box>
  );
}
