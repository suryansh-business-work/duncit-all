import { Reveal } from '@/animations/Reveal';
import type { HomePod } from '@/hooks/useHomeFeed';
import { POD_CARD_RAIL_WIDTH, PodCard } from '@/components/home/PodCard';
import { SeeAllCard } from '@/components/home/SeeAllCard';
import { ScrollRail } from '@/components/ScrollRail';
import { TrackedView, podExposure } from '@/components/clickstream';
import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';

interface HomeFeaturedPodsProps {
  pods: HomePod[];
  /** Full "happening nearby" count — a trailing See-all card appears when the
   * rail is capped below it. */
  totalCount: number;
  /** True while a vibe chip / sheet filter narrows the rail: the full screen
   * is unfiltered, so the card drops its count and its jump-to-index. */
  filtered: boolean;
  onOpenPod: (pod: HomePod) => void;
  /** Opens the full list, landing on `startIndex` (the first unseen pod). */
  onSeeAll: (startIndex?: number) => void;
  /** The category pill over each card's image (mock: "Sports"). */
  categoryLabelOf?: (pod: HomePod) => string | null;
  /** Save state + toggle; omit to hide the save buttons (signed-out). */
  savedOf?: (podDocId: string) => boolean;
  /** True while THAT pod's toggle is in flight — its icon becomes a spinner. */
  savingOf?: (podDocId: string) => boolean;
  onToggleSave?: (podDocId: string) => void;
}

/** Horizontal strip of the soonest pods — RN port of mWeb's HomeFeaturedPods. */
export function HomeFeaturedPods({
  pods,
  totalCount,
  filtered,
  onOpenPod,
  onSeeAll,
  categoryLabelOf,
  savedOf,
  savingOf,
  onToggleSave,
}: Readonly<HomeFeaturedPodsProps>) {
  const onRailScroll = useClickstreamScroll('home-featured-pods', true);
  if (pods.length === 0) return null;

  return (
    <ScrollRail
      testID="home-featured-pods-scroll"
      gap={12}
      paddingHorizontal={16}
      onScrolled={onRailScroll}
    >
      {pods.map((pod, index) => (
        <Reveal key={pod.id} index={index} scale>
          <TrackedView {...podExposure('home-nearby', pod.id, index)}>
            <PodCard
              pod={pod}
              width={POD_CARD_RAIL_WIDTH}
              showPlace={false}
              onPress={() => onOpenPod(pod)}
              categoryLabel={categoryLabelOf?.(pod)}
              saved={savedOf?.(pod.id) ?? false}
              saving={savingOf?.(pod.id) ?? false}
              onToggleSave={onToggleSave ? () => onToggleSave(pod.id) : undefined}
            />
          </TrackedView>
        </Reveal>
      ))}
      {totalCount > pods.length ? (
        <SeeAllCard
          testID="happening-nearby-see-all-card"
          count={filtered ? undefined : totalCount - pods.length}
          onPress={() => onSeeAll(filtered ? undefined : pods.length)}
        />
      ) : null}
    </ScrollRail>
  );
}
