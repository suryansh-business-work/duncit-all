import { Text, XStack, YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import type { PodCardPod } from '@/components/home/PodCard';
import { ProfilePodPhoto } from '@/components/profile/ProfilePodCard';
import type { ProfilePodText } from '@/utils/profile-pod-text';
import { radii } from '@duncit/auth-tokens';

/** A past pod on a profile tab: a small photo beside its words. mWeb twin:
 * profile-tabs/ProfilePodRow. */
export function ProfilePodRow({
  pod,
  text,
  onPress,
}: Readonly<{ pod: PodCardPod; text: ProfilePodText; onPress: () => void }>) {
  const testID = `pod-card-${pod.pod_id}`;
  return (
    <PressScale testID={testID} accessibilityLabel={text.label} onPress={onPress}>
      <XStack alignItems="center" gap={16}>
        <YStack
          width={112}
          height={63}
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
        >
          <ProfilePodPhoto pod={pod} iconSize={24} />
        </YStack>
        <YStack flex={1} gap={2}>
          <Text fontSize={14} fontWeight="700" color="$color" numberOfLines={1}>
            {pod.pod_title}
          </Text>
          <Text testID={`${testID}-when`} fontSize={12} color="$muted" numberOfLines={1}>
            {text.when}
          </Text>
          <Text testID={`${testID}-who`} fontSize={12} color="$muted" numberOfLines={1}>
            {text.who}
          </Text>
        </YStack>
      </XStack>
    </PressScale>
  );
}
