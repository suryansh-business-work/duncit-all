import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import type { HomePod } from '@/hooks/useHomeFeed';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { podCardText } from '@/utils/pod-card-text';
import { podImageUrl } from '@/utils/pod-format';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl, isVideoUrl, podCoverHeight } from '@duncit/utils';
import { WholePicture } from '@/components/WholePicture';

/** The small card's footprint — mWeb's PreviousPodCard draws the same. */
export const PREVIOUS_CARD = { width: 192, height: 160 } as const;
const IMAGE_WIDTH = 480;

/** A pod that is over, small: its photo, its title, and the day with who turned
 * up. mWeb twin: home-page/PreviousPodCard. */
export function PreviousPodCard({ pod, onPress }: Readonly<{ pod: HomePod; onPress: () => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const text = podCardText(pod, t);
  const stored = podImageUrl(pod);
  const image = stored && !isVideoUrl(stored) ? imageSourceUrl(stored, IMAGE_WIDTH) : null;
  return (
    <PressScale testID={`pod-card-${pod.pod_id}`} accessibilityLabel={text.label} onPress={onPress}>
      <YStack width={PREVIOUS_CARD.width} height={PREVIOUS_CARD.height} gap={8}>
        <YStack
          height={podCoverHeight(PREVIOUS_CARD.width)}
          borderRadius={radii.xs}
          overflow="hidden"
          alignItems="center"
          justifyContent="center"
          backgroundColor="$soft"
        >
          {image ? (
            <WholePicture uri={image} />
          ) : (
            <MaterialIcons name="event" size={32} color={muted} />
          )}
        </YStack>
        <YStack>
          <Text fontSize={15} lineHeight={24} fontWeight="600" color="$color" numberOfLines={1}>
            {pod.pod_title}
          </Text>
          <Text fontSize={13} lineHeight={20} color="$muted" numberOfLines={1}>
            {[`${text.day} ${text.month}`.trim(), text.joiningText || text.spotsText]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </YStack>
      </YStack>
    </PressScale>
  );
}
