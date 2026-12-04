import { YStack } from 'tamagui';

import { UI_SPACE } from '@/components/ui-standard';
import { useDetailNav } from '@/hooks/useDetailNav';

import { DiscoverNearbyCard } from './DiscoverNearbyCard';
import { HostCtaBanner } from './HostCtaBanner';

interface Props {
  isHost: boolean;
  /** Admin › Branding's host card picture. */
  hostImageUrl?: string | null;
  onCreatePod: () => void;
  onBecomeHost: () => void;
}

/**
 * Home's two feature cards, one cluster under the category tiles as in the
 * mockup: "Host your own pod", then "Discover pods near you". mWeb twin: the
 * same pair on HomePage.
 */
export function HomePromoCards({
  isHost,
  hostImageUrl,
  onCreatePod,
  onBecomeHost,
}: Readonly<Props>) {
  const { openDiscoverNearby } = useDetailNav();
  return (
    <YStack gap={UI_SPACE.cluster} testID="home-promo-cards">
      <HostCtaBanner
        isHost={isHost}
        imageUrl={hostImageUrl}
        onCreatePod={onCreatePod}
        onBecomeHost={onBecomeHost}
      />
      <DiscoverNearbyCard onPress={openDiscoverNearby} />
    </YStack>
  );
}
