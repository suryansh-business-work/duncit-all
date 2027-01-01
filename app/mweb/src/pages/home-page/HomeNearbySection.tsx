import type { ComponentProps } from 'react';
import { useNavigate } from 'react-router';
import { Box } from '@mui/material';
import Entrance from '../../components/motion/Entrance';
import PodOrderingInfo from '../../components/pod-ordering/PodOrderingInfo';
import { useTranslation } from '../../i18n/useTranslation';
import HomeFeaturedPods from './HomeFeaturedPods';
import HomeSection from './HomeSection';

type Props = ComponentProps<typeof HomeFeaturedPods>;

/** The "Happening nearby" title and its rail. With no pod nearby the whole
 * section goes, title included — a heading over nothing reads as a broken
 * page. The tour skips its "home-pods" stop while it is absent. Native twin:
 * HappeningNearbySection. */
export default function HomeNearbySection(props: Readonly<Props>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  if (props.pods.length === 0) return null;
  return (
    <Entrance enter={2}>
      <HomeSection
        testId="happening-nearby"
        title={t('mweb.home.happeningNearbyTitle')}
        titleAfter={<PodOrderingInfo list="pods" />}
        onSeeAll={() => navigate('/happening-nearby')}
      >
        <Box data-tour="home-pods">
          <HomeFeaturedPods {...props} />
        </Box>
      </HomeSection>
    </Entrance>
  );
}
