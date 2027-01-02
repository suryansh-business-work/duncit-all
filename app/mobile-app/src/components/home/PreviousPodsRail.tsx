import { Reveal } from '@/animations/Reveal';
import { HomeSection } from '@/components/home/HomeSection';
import { PREVIOUS_CARD, PreviousPodCard } from '@/components/home/PreviousPodCard';
import { SeeAllCard } from '@/components/home/SeeAllCard';
import { ScrollRail } from '@/components/ScrollRail';
import { AIRY_SPACE } from '@/components/ui-standard';
import type { HomePod } from '@/hooks/useHomeFeed';
import { useTranslation } from '@/hooks/useTranslation';

/** Max entries shown on the home rail before the See-all card takes over. */
const RAIL_CAP = 10;

interface Props {
  pods: HomePod[];
  /** True while a vibe chip / sheet filter narrows the rail: the full screen
   * is unfiltered, so the card drops its count and its jump-to-index. */
  filtered: boolean;
  /** Opens the full list; a numeric startIndex lands on the first unseen pod. */
  onSeeAll: (startIndex?: number) => void;
  onOpenPod: (pod: HomePod) => void;
}

/** Bottom-of-home rail of pods whose date has already passed, with a "See all"
 * link to the dedicated Previous Pods screen (bug 8). Hidden when there are none. */
export function PreviousPodsRail({ pods, filtered, onSeeAll, onOpenPod }: Readonly<Props>) {
  const { t } = useTranslation();
  if (pods.length === 0) return null;

  return (
    <HomeSection
      testID="previous-pods"
      title={t('mweb.home.previousPodsTitle')}
      onSeeAll={() => onSeeAll()}
      seeAllLabel={t('mweb.home.seeAllPreviousPods')}
    >
      <ScrollRail
        testID="previous-pods-rail-scroll"
        gap={AIRY_SPACE.title}
        paddingHorizontal={AIRY_SPACE.gutter}
        arrows={false}
        depth
      >
        {pods.slice(0, RAIL_CAP).map((pod, index) => (
          <Reveal key={pod.id} index={index} scale>
            <PreviousPodCard pod={pod} onPress={() => onOpenPod(pod)} />
          </Reveal>
        ))}
        {pods.length > RAIL_CAP ? (
          <SeeAllCard
            testID="previous-pods-see-all-card"
            {...PREVIOUS_CARD}
            count={filtered ? undefined : pods.length - RAIL_CAP}
            onPress={() => onSeeAll(filtered ? undefined : RAIL_CAP)}
          />
        ) : null}
      </ScrollRail>
    </HomeSection>
  );
}
