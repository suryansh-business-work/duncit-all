import { Box } from '@mui/material';
import { useNavigate } from 'react-router';
import { useTranslation } from '../../i18n/useTranslation';
import DepthItem from '../../components/motion/DepthItem';
import Entrance from '../../components/motion/Entrance';
import ClubSection from './ClubSection';
import HomeEmptyState from './HomeEmptyState';
import HomeRail from './HomeRail';
import HomeSection from './HomeSection';
import type { CardClub, CardPod } from '../../utils/cardTypes';

interface Props {
  clubs: CardClub[];
  podsByClub: Map<string, CardPod[]>;
  /** Happening Nearby has cards, so an empty club rail is not an empty feed. */
  hasFeaturedPods: boolean;
  categoryLabelOf?: (pod: CardPod) => string | null;
  categoryIconOf?: (pod: CardPod) => string | null | undefined;
}

/** "Clubs near you": one rail of the clubs with pods coming up, each card
 * carrying its next pods, or the empty state when the feed has nothing. Native
 * twin: HomeClubRails. */
export default function HomeClubsSection({ clubs, podsByClub, hasFeaturedPods, ...card }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (clubs.length === 0) return hasFeaturedPods ? null : <HomeEmptyState />;
  return (
    <Box data-tour="home-clubs">
      <HomeSection testId="home-clubs" title={t('mweb.home.clubsNearYou')} onSeeAll={() => navigate('/clubs')}>
        <HomeRail testId="home-clubs-rail" alignItems="flex-start">
          {clubs.map((club, index) => (
            <DepthItem key={club.id}>
              <Entrance enter={index + 2}>
                <ClubSection club={club} clubPods={podsByClub.get(club.id) ?? []} {...card} />
              </Entrance>
            </DepthItem>
          ))}
        </HomeRail>
      </HomeSection>
    </Box>
  );
}
