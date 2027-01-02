import { useNavigate } from 'react-router';
import HomeRail from './HomeRail';
import HomeSection from './HomeSection';
import PreviousPodCard, { PREVIOUS_CARD_WIDTH } from './PreviousPodCard';
import SeeAllCard from './SeeAllCard';
import { openPod } from '../../lib/open-pod';
import { useTranslation } from '../../i18n/useTranslation';

/** Max entries shown on the home rail before the See-all card takes over. */
const RAIL_CAP = 10;

interface Props {
  pods: any[];
  /** True while a vibe chip / sheet filter narrows the rail: the full page is
   * unfiltered, so the card drops its count and its jump-to-index. */
  filtered: boolean;
}

/** Bottom-of-home rail of pods whose date has already passed, with a "See all"
 * link to the dedicated Previous Pods page (bug 8). Hidden when there are none. */
export default function PreviousPodsRail({ pods, filtered }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (pods.length === 0) return null;

  return (
    <HomeSection
      testId="previous-pods"
      title={t('mweb.home.previousPodsTitle')}
      onSeeAll={() => navigate('/previous-pods')}
    >
      <HomeRail testId="previous-pods-rail-list" depth>
        {pods.slice(0, RAIL_CAP).map((pod: any) => (
          <PreviousPodCard key={pod.id} pod={pod} onOpen={() => openPod(navigate, pod)} />
        ))}
        {pods.length > RAIL_CAP && (
          <SeeAllCard
            count={filtered ? undefined : pods.length - RAIL_CAP}
            width={PREVIOUS_CARD_WIDTH}
            onClick={() => navigate(filtered ? '/previous-pods' : `/previous-pods?from=${RAIL_CAP}`)}
          />
        )}
      </HomeRail>
    </HomeSection>
  );
}
