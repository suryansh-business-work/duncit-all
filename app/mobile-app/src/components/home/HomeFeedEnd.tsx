import type { ComponentProps } from 'react';
import { YStack } from 'tamagui';

import { Reveal } from '@/animations/Reveal';
import { AdSlot } from '@/components/ads/AdSlot';
import { HomeRandomPods } from '@/components/home/HomeRandomPods';
import {
  SomethingForYouRail,
  openSomethingForYouTarget,
} from '@/components/home/SomethingForYouRail';
import { AIRY_SPACE } from '@/components/ui-standard';

/** What closes Home under Previous pods: the promo cards, a random mix of the
 * city's pods, then the banner ad. A fragment, so each keeps the feed's gap. */
export function HomeFeedEnd(props: Readonly<ComponentProps<typeof HomeRandomPods>>) {
  return (
    <>
      {/* No Reveal: an empty wrapper would still take a section's gap. */}
      <SomethingForYouRail onOpen={openSomethingForYouTarget} />
      <HomeRandomPods {...props} />
      <Reveal index={7}>
        <YStack paddingHorizontal={AIRY_SPACE.gutter}>
          <AdSlot position="HOME_BOTTOM" variant="banner" />
        </YStack>
      </Reveal>
    </>
  );
}
