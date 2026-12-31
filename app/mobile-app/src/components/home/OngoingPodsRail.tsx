import { useWindowDimensions } from 'react-native';

import { Reveal } from '@/animations/Reveal';
import { LivePodCard } from '@/components/home/LivePodCard';
import { ScrollRail } from '@/components/ScrollRail';
import { AIRY_SPACE } from '@/components/ui-standard';
import type { HomePod } from '@/hooks/useHomeFeed';

interface Props {
  pods: HomePod[];
  onOpenPod: (pod: HomePod) => void;
}

/** How much of the next card shows when more than one pod is running. */
const PEEK = 32;

/**
 * The pods that are RUNNING right now — started, not yet finished — as slim
 * "Live now" tickets above the coming ones. They only move to Previous once
 * their end time passes.
 *
 * There is no See-all: the band is bounded by the pods' own end times, not by a
 * page size. A card opens the pod detail as everywhere else, which is where a
 * running pod is joined (after an "already ongoing" confirm), so nothing here
 * offers a join. mWeb twin: OngoingPodsRail.
 */
export function OngoingPodsRail({ pods, onOpenPod }: Readonly<Props>) {
  const full = useWindowDimensions().width - 2 * AIRY_SPACE.gutter;
  if (pods.length === 0) return null;
  const width = pods.length === 1 ? full : full - PEEK;

  return (
    <ScrollRail
      testID="ongoing-pods-rail"
      gap={AIRY_SPACE.title}
      paddingHorizontal={AIRY_SPACE.gutter}
      arrows={false}
    >
      {pods.map((pod, index) => (
        <Reveal key={pod.id} index={index} scale>
          <LivePodCard pod={pod} width={width} onPress={() => onOpenPod(pod)} />
        </Reveal>
      ))}
    </ScrollRail>
  );
}
