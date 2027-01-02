import type { ComponentProps } from 'react';

import { Reveal } from '@/animations/Reveal';
import { HomeFeaturedPods } from '@/components/home/HomeFeaturedPods';
import { HomeSection } from '@/components/home/HomeSection';
import { PodOrderingInfo } from '@/components/pod-ordering/PodOrderingInfo';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

/** The "Happening nearby" title and its rail. With no pod nearby the whole
 * section goes, title included — a heading over nothing reads as a broken
 * screen. The tour skips its "home-pods" stop while it is absent. mWeb twin:
 * HomeNearbySection. */
export function HappeningNearbySection(props: Readonly<ComponentProps<typeof HomeFeaturedPods>>) {
  const { t } = useTranslation();
  if (props.pods.length === 0) return null;
  return (
    <Reveal enter={2}>
      <HomeSection
        testID="happening-nearby"
        title={t('mweb.home.happeningNearbyTitle')}
        titleAfter={<PodOrderingInfo list="pods" />}
        onSeeAll={() => props.onSeeAll()}
        seeAllLabel={t('mweb.home.seeAllLivePods')}
      >
        <TourAnchor tour="home" anchor="home-pods">
          <HomeFeaturedPods {...props} />
        </TourAnchor>
      </HomeSection>
    </Reveal>
  );
}
