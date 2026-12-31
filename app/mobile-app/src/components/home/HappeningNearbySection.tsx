import type { ComponentProps } from 'react';
import { YStack } from 'tamagui';

import { Reveal } from '@/animations/Reveal';
import { HomeFeaturedPods } from '@/components/home/HomeFeaturedPods';
import { HomeSection } from '@/components/home/HomeSection';
import { PodOrderingLink } from '@/components/pod-ordering/PodOrderingLink';
import { AIRY_SPACE } from '@/components/ui-standard';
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
    <Reveal index={2}>
      <HomeSection
        testID="happening-nearby"
        title={t('mweb.home.happeningNearbyTitle')}
        onSeeAll={() => props.onSeeAll()}
        seeAllLabel={t('mweb.home.seeAllLivePods')}
      >
        <TourAnchor tour="home" anchor="home-pods">
          <HomeFeaturedPods {...props} />
        </TourAnchor>
        <YStack paddingHorizontal={AIRY_SPACE.gutter}>
          <PodOrderingLink />
        </YStack>
      </HomeSection>
    </Reveal>
  );
}
