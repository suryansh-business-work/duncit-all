import { Box } from '@mui/material';
import { useNavigate } from 'react-router';
import { useTranslation } from '../../i18n/useTranslation';
import ClubSection from './ClubSection';
import HomeEmptyState from './HomeEmptyState';
import HomeRail from './HomeRail';
import HomeSection from './HomeSection';

interface Props {
  clubs: any[];
  podsByClub: Map<string, any[]>;
  categoryLabelOf?: (pod: any) => string | null;
  categoryIconOf?: (pod: any) => string | null | undefined;
}

/** "Clubs near you": one rail of the clubs with pods coming up, each card
 * carrying its next pods, or the empty state when there are none. Native twin:
 * HomeClubRails. */
export default function HomeClubsSection({ clubs, podsByClub, ...card }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (clubs.length === 0) return <HomeEmptyState />;
  return (
    <Box data-tour="home-clubs">
      <HomeSection testId="home-clubs" title={t('mweb.home.clubsNearYou')} onSeeAll={() => navigate('/clubs')}>
        <HomeRail testId="home-clubs-rail" alignItems="flex-start">
          {clubs.map((club) => (
            <ClubSection key={club.id} club={club} clubPods={podsByClub.get(club.id) ?? []} {...card} />
          ))}
        </HomeRail>
      </HomeSection>
    </Box>
  );
}
