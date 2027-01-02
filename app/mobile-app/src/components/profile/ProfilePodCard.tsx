import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl, isVideoUrl } from '@duncit/utils';

import { PressScale } from '@/animations/PressScale';
import { WholePicture } from '@/components/WholePicture';
import type { PodCardPod } from '@/components/home/PodCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { podImageUrl } from '@/utils/pod-format';
import type { ProfilePodText } from '@/utils/profile-pod-text';

/** The card's widest render in device pixels. */
const IMAGE_WIDTH = 720;

/** A pod's photo, card-sized. A video address is left alone: resizing one is a
 * metered video re-encode. */
export function ProfilePodPhoto({
  pod,
  iconSize,
}: Readonly<{ pod: PodCardPod; iconSize: number }>) {
  const { muted } = useThemeColors();
  const stored = podImageUrl(pod);
  const image = stored && !isVideoUrl(stored) ? imageSourceUrl(stored, IMAGE_WIDTH) : stored;
  if (image) return <WholePicture uri={image} />;
  return (
    <YStack flex={1} alignItems="center" justifyContent="center">
      <MaterialIcons name="event" size={iconSize} color={muted} />
    </YStack>
  );
}

/** An upcoming pod on a profile tab: the photo, then title, when and where,
 * and who or how full. mWeb twin: profile-tabs/ProfilePodCard. */
export function ProfilePodCard({
  pod,
  text,
  onPress,
}: Readonly<{ pod: PodCardPod; text: ProfilePodText; onPress: () => void }>) {
  const testID = `pod-card-${pod.pod_id}`;
  return (
    <PressScale testID={testID} accessibilityLabel={text.label} onPress={onPress}>
      <YStack gap={4}>
        <YStack
          width="100%"
          aspectRatio={16 / 9}
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
          marginBottom={8}
        >
          <ProfilePodPhoto pod={pod} iconSize={40} />
        </YStack>
        <Text fontSize={16} fontWeight="700" color="$color" numberOfLines={1}>
          {pod.pod_title}
        </Text>
        <Text testID={`${testID}-when`} fontSize={12.5} color="$muted" numberOfLines={1}>
          {text.when}
        </Text>
        <XStack alignItems="center" justifyContent="space-between" gap={12} marginTop={4}>
          <Text testID={`${testID}-who`} flex={1} fontSize={12.5} color="$muted" numberOfLines={1}>
            {text.who}
          </Text>
          <Text testID={`${testID}-price`} fontSize={15} fontWeight="700" color="$color">
            {text.price}
          </Text>
        </XStack>
        {text.fill === null ? null : (
          <XStack
            testID={`${testID}-bar`}
            height={4}
            borderRadius={2}
            marginTop={4}
            backgroundColor="$soft"
          >
            <YStack
              width={`${Math.round(text.fill * 100)}%`}
              borderRadius={2}
              backgroundColor="$primary"
            />
          </XStack>
        )}
      </YStack>
    </PressScale>
  );
}
