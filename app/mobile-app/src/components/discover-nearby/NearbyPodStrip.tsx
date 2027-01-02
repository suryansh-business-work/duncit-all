import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl, isVideoUrl, podCoverHeight, type NearbyPodRow } from '@duncit/utils';

import { PressScale } from '@/animations/PressScale';
import { WholePicture } from '@/components/WholePicture';
import { useDetailNav } from '@/hooks/useDetailNav';
import type { NearbyPod } from '@/hooks/useNearbyPods';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { podCardText } from '@/utils/pod-card-text';
import { podImageUrl } from '@/utils/pod-format';

const CARD_WIDTH = 280;
const THUMB_WIDTH = 96;

function StripCard({ pod, distanceKm }: Readonly<{ pod: NearbyPod; distanceKm: number }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { openPod } = useDetailNav();
  const text = podCardText(pod, t);
  const distance = t('discoverNearby.distance', { vars: { distance: String(distanceKm) } });
  const stored = podImageUrl(pod);
  const image = stored && !isVideoUrl(stored) ? imageSourceUrl(stored, THUMB_WIDTH * 3) : null;

  return (
    <PressScale
      testID={`nearby-strip-${pod.id}`}
      accessibilityLabel={`${text.label}, ${distance}`}
      onPress={() => openPod(pod.club_slug, pod.pod_id, pod.id)}
    >
      <XStack
        width={CARD_WIDTH}
        padding={8}
        gap={10}
        borderRadius={16}
        alignItems="center"
        backgroundColor="$surface"
      >
        <YStack
          width={THUMB_WIDTH}
          height={podCoverHeight(THUMB_WIDTH)}
          borderRadius={radii.xs}
          overflow="hidden"
          alignItems="center"
          justifyContent="center"
          backgroundColor="$soft"
        >
          {image ? (
            <WholePicture uri={image} />
          ) : (
            <MaterialIcons name="event" size={24} color={muted} />
          )}
        </YStack>
        <YStack flex={1}>
          <Text numberOfLines={1} fontSize={14} fontWeight="700" color="$color">
            {pod.pod_title}
          </Text>
          <Text numberOfLines={1} fontSize={12} color="$muted">
            {`${text.day} ${text.month} · ${text.timeText}`}
          </Text>
          <Text numberOfLines={1} fontSize={12} color="$muted">
            {`${distance} · ${text.priceText}`}
          </Text>
        </YStack>
      </XStack>
    </PressScale>
  );
}

/** The pods the search found, under the map, nearest first; a card opens its pod. mWeb twin: NearbyPodStrip. */
export function NearbyPodStrip({ rows }: Readonly<{ rows: readonly NearbyPodRow<NearbyPod>[] }>) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  return (
    <ScrollView
      testID="nearby-strip"
      aria-label={t('discoverNearby.podList')}
      horizontal
      flexGrow={0}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, padding: 10 }}
    >
      {rows.map((row) => (
        <StripCard key={row.pod.id} pod={row.pod} distanceKm={row.distance_km} />
      ))}
    </ScrollView>
  );
}
