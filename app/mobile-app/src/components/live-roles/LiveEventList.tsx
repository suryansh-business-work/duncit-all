import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { livePlace, type LivePod, type LiveRole } from '@/utils/live-roles';

interface Props {
  role: LiveRole;
  pods: LivePod[];
  onPick: (podId: string) => void;
}

/** Every live pod under one role, each with its space, to pick one from. */
export function LiveEventList({ role, pods, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { muted } = useThemeColors();
  return (
    <YStack gap={spacing.sm} testID="live-event-list">
      {pods.map((pod) => {
        const count =
          role === 'ticket'
            ? ''
            : t('mweb.liveRoles.presentCount', {
                vars: { present: pod.attended_count, total: pod.guest_count },
              });
        const detail = [formatTime(pod.starts_at), livePlace(pod), count]
          .filter(Boolean)
          .join(' · ');
        return (
          <XStack
            key={pod.pod_id}
            testID={`live-event-${pod.pod_id}`}
            role="button"
            tabIndex={0}
            aria-label={`${pod.title}, ${detail}`}
            onPress={() => onPick(pod.pod_id)}
            alignItems="center"
            gap={spacing.md}
            minHeight={TOUCH_TARGET}
            padding={spacing.md}
            borderRadius={radii.lg}
            borderWidth={1}
            borderColor="$borderColor"
            pressStyle={PRESS_STYLE.surface}
          >
            <YStack flex={1}>
              <Text fontSize={typography.size.body} fontWeight="600" color="$color">
                {pod.title}
              </Text>
              <Text fontSize={typography.size.hint} color="$muted">
                {detail}
              </Text>
            </YStack>
            <MaterialIcons name="chevron-right" size={20} color={muted} />
          </XStack>
        );
      })}
    </YStack>
  );
}
