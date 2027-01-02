import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { pickRandomPods } from '@duncit/utils';
import HomeRail from './HomeRail';
import HomeSection from './HomeSection';
import PodCard from './PodCard';
import { openPod } from '../../lib/open-pod';
import { useTranslation } from '../../i18n/useTranslation';
import type { CardPod } from '../../utils/cardTypes';

interface Props {
  /** The upcoming pods of the chosen city — Home's own feed, no second read. */
  pods: CardPod[];
  categoryLabelOf?: (pod: CardPod) => string | null;
  categoryIconOf?: (pod: CardPod) => string | null | undefined;
}

/** Home's last row: a swipeable mix of the city's pods, absent when there are
 * none. Native twin: components/home/HomeRandomPods. */
export default function HomeRandomPods({ pods, categoryLabelOf, categoryIconOf }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // One mix per visit: a refetch must not reshuffle the row under a finger.
  const [seed] = useState(() => Math.random());
  const picks = useMemo(() => pickRandomPods(pods, seed), [pods, seed]);
  if (picks.length === 0) return null;

  return (
    <HomeSection testId="random-pods" title={t('mweb.home.randomPodsTitle')}>
      <HomeRail testId="random-pods-rail" depth>
        {picks.map((pod) => (
          <PodCard
            key={pod.id}
            pod={pod}
            showPlace={false}
            categoryLabel={categoryLabelOf?.(pod)}
            categoryIcon={categoryIconOf?.(pod)}
            onOpen={() => openPod(navigate, pod)}
          />
        ))}
      </HomeRail>
    </HomeSection>
  );
}
