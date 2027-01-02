import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { HomePod } from '@/hooks/useHomeFeed';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formatTime } from '@/utils/date-format';
import { podCardText } from '@/utils/pod-card-text';
import { podImageUrl } from '@/utils/pod-format';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl, isVideoUrl, podCoverHeight } from '@duncit/utils';
import { WholePicture } from '@/components/WholePicture';

const THUMB_WIDTH = 320;
const THUMB_BOX_WIDTH = 96;

interface Props {
  pod: HomePod;
  width: number;
  onPress: () => void;
}

/** A pod that is on right now, as a slim ticket: its photo, "Live now", the
 * title, and when it ends with who joined. mWeb twin: home-page/LivePodCard. */
export function LivePodCard({ pod, width, onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const text = podCardText(pod, t);
  const stored = podImageUrl(pod);
  const image = stored && !isVideoUrl(stored) ? imageSourceUrl(stored, THUMB_WIDTH) : null;
  const ends = formatTime(pod.pod_end_date_time ?? null);
  const live = t('mweb.home.liveNow');
  const line = [ends ? t('mweb.home.endsAt', { vars: { time: ends } }) : '', text.joiningText]
    .filter(Boolean)
    .join(' · ');
  return (
    <PressScale
      testID={`pod-card-${pod.pod_id}`}
      accessibilityLabel={`${text.label}, ${live}`}
      onPress={onPress}
    >
      <SurfaceCard width={width} flexDirection="row" alignItems="center" gap={16} padding={8}>
        <YStack
          width={THUMB_BOX_WIDTH}
          height={podCoverHeight(THUMB_BOX_WIDTH)}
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
        <YStack flex={1} minWidth={0}>
          <XStack alignItems="center" gap={8}>
            <YStack width={8} height={8} borderRadius={4} backgroundColor="$success" />
            <Text fontSize={12} lineHeight={16} fontWeight="700" color="$success">
              {live}
            </Text>
          </XStack>
          <Text fontSize={16} lineHeight={24} fontWeight="600" color="$color" numberOfLines={1}>
            {pod.pod_title}
          </Text>
          <Text fontSize={13} lineHeight={20} color="$muted" numberOfLines={1}>
            {line || text.spotsText}
          </Text>
        </YStack>
        <MaterialIcons name="chevron-right" size={24} color={muted} />
      </SurfaceCard>
    </PressScale>
  );
}
