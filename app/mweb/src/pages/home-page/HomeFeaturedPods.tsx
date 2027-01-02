import { useNavigate } from 'react-router';
import HomeRail from './HomeRail';
import PodCard from './PodCard';
import SeeAllCard from './SeeAllCard';
import { openPod } from '../../lib/open-pod';
import type { CardPod } from '../../utils/cardTypes';

interface HomeFeaturedPodsProps {
  pods: CardPod[];
  /** Full "happening nearby" count — a trailing See-all card appears when the
   * rail is capped below it. */
  totalCount: number;
  /** True while a vibe chip / sheet filter narrows the rail: the full page is
   * unfiltered, so the card drops its count and its jump-to-index. */
  filtered: boolean;
  /** The category pill over the image (mock: "Sports"). */
  categoryLabelOf?: (pod: CardPod) => string | null;
  /** That category's icon, inside the pill. */
  categoryIconOf?: (pod: CardPod) => string | null | undefined;
}

/** The "Happening nearby" rail — the same event card every other rail uses
 * (native twin: HomeFeaturedPods). */
export default function HomeFeaturedPods({
  pods,
  totalCount,
  filtered,
  categoryLabelOf,
  categoryIconOf,
}: Readonly<HomeFeaturedPodsProps>) {
  const navigate = useNavigate();
  if (pods.length === 0) return null;

  return (
    <HomeRail testId="home-featured-pods-rail" depth>
      {pods.map((pod) => (
        <PodCard
          key={pod.id}
          pod={pod}
          showPlace={false}
          categoryLabel={categoryLabelOf?.(pod)}
          categoryIcon={categoryIconOf?.(pod)}
          onOpen={() => openPod(navigate, pod)}
        />
      ))}
      {totalCount > pods.length && (
        <SeeAllCard
          count={filtered ? undefined : totalCount - pods.length}
          width={200}
          onClick={() =>
            navigate(filtered ? '/happening-nearby' : `/happening-nearby?from=${pods.length}`)
          }
        />
      )}
    </HomeRail>
  );
}
