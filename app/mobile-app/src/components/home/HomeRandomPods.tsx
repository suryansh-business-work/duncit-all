import { useMemo, useState } from 'react';
import { pickRandomPods } from '@duncit/utils';

import type { HomePod } from '@/hooks/useHomeFeed';
import { HomeSection } from '@/components/home/HomeSection';
import { POD_CARD_RAIL_WIDTH, PodCard } from '@/components/home/PodCard';
import { ScrollRail } from '@/components/ScrollRail';
import { AIRY_SPACE } from '@/components/ui-standard';
import { TrackedView, podExposure } from '@/components/clickstream';
import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The upcoming pods of the chosen city — Home's own feed, no second read. */
  pods: HomePod[];
  onOpenPod: (pod: HomePod) => void;
  categoryLabelOf?: (pod: HomePod) => string | null;
  categoryIconOf?: (pod: HomePod) => string | null | undefined;
}

/** Home's last row: a swipeable mix of the city's pods, absent when there are
 * none. mWeb twin: home-page/HomeRandomPods. */
export function HomeRandomPods({
  pods,
  onOpenPod,
  categoryLabelOf,
  categoryIconOf,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const onRailScroll = useClickstreamScroll('home-random-pods', true);
  // One mix per visit: a refetch must not reshuffle the row under a finger.
  const [seed] = useState(() => Math.random());
  const picks = useMemo(() => pickRandomPods(pods, seed), [pods, seed]);
  if (picks.length === 0) return null;

  return (
    <HomeSection testID="random-pods" title={t('mweb.home.randomPodsTitle')}>
      <ScrollRail
        testID="random-pods-rail"
        gap={AIRY_SPACE.title}
        paddingHorizontal={AIRY_SPACE.gutter}
        arrows={false}
        depth
        onScrolled={onRailScroll}
      >
        {picks.map((pod, index) => (
          <TrackedView key={pod.id} {...podExposure('home-random', pod.id, index)}>
            <PodCard
              pod={pod}
              width={POD_CARD_RAIL_WIDTH}
              showPlace={false}
              onPress={() => onOpenPod(pod)}
              categoryLabel={categoryLabelOf?.(pod)}
              categoryIcon={categoryIconOf?.(pod)}
            />
          </TrackedView>
        ))}
      </ScrollRail>
    </HomeSection>
  );
}
