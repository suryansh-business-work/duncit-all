import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { coverImageUrl, formatStatementMoney } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { PodThumb } from '@/components/host-manage/PodThumb';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RecentHostPod } from './useRecentHostPods';

interface Props {
  pods: readonly RecentHostPod[];
  currencySymbol: string;
  onRepeat: (podId: string) => void;
}

/** The host's latest pods in one card, each a tap away from Host Again.
 * mWeb twin: StartRepeatList. */
export function StartRepeatList({ pods, currencySymbol, onRepeat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const podLine = (pod: RecentHostPod) =>
    [
      pod.locality,
      t('mweb.createPod.start.spots', { count: pod.no_of_spots }),
      pod.pod_type === 'FREE'
        ? t('mweb.createPod.summaryFree')
        : formatStatementMoney(pod.pod_amount, currencySymbol),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <SurfaceCard gap={4}>
      {pods.map((pod, index) => (
        <XStack
          key={pod.id}
          testID={`create-pod-start-repeat-${pod.id}`}
          role="button"
          tabIndex={0}
          aria-label={`${pod.pod_title}, ${podLine(pod)}`}
          onPress={() => onRepeat(pod.id)}
          alignItems="center"
          gap={12}
          paddingVertical={8}
          borderTopWidth={index === 0 ? 0 : 1}
          borderColor="$borderColor"
          pressStyle={PRESS_STYLE.control}
        >
          <PodThumb uri={coverImageUrl(pod.pod_images_and_videos)} />
          <YStack flex={1} gap={2}>
            <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
              {pod.pod_title}
            </Text>
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {podLine(pod)}
            </Text>
          </YStack>
          <MaterialIcons name="chevron-right" size={20} color={muted} aria-hidden />
        </XStack>
      ))}
    </SurfaceCard>
  );
}
