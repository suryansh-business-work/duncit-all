import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { livePlace, type LivePod, type LiveRole } from '@/utils/live-roles';

import { LiveThumb } from './LiveThumb';
import { RiseItem } from '@/animations/RiseItem';

const THUMB = 52;

interface Props {
  role: LiveRole;
  pods: LivePod[];
  onPick: (podId: string) => void;
}

/** Every live pod under one role, each with its space, to pick one from. */
export function LiveEventList({ role, pods, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { primary } = useThemeColors();
  return (
    <YStack gap={spacing.sm} testID="live-event-list">
      {pods.map((pod, index) => {
        // A guest is told when and where; a job is told where and whose.
        const detail =
          role === 'ticket'
            ? [formatTime(pod.starts_at), livePlace(pod)]
            : [pod.space_name || pod.venue_name, role === 'host' ? '' : pod.host?.name];
        const line = detail.filter(Boolean).join(' · ');
        const arrived =
          role === 'ticket'
            ? ''
            : t('mweb.liveRoles.arrivedOf', {
                vars: { present: pod.attended_count, total: pod.guest_count },
              });
        return (
          <RiseItem key={pod.pod_id} index={index}>
            <XStack
              testID={`live-event-${pod.pod_id}`}
              role="button"
              tabIndex={0}
              aria-label={[pod.title, line, arrived].filter(Boolean).join(', ')}
              onPress={() => onPick(pod.pod_id)}
              alignItems="center"
              gap={spacing.md}
              minHeight={TOUCH_TARGET}
              padding={spacing.md}
              borderRadius={radii.lg}
              backgroundColor="$surface"
              pressStyle={PRESS_STYLE.surface}
            >
              <LiveThumb url={pod.image_url} size={THUMB} />
              <YStack flex={1} minWidth={0}>
                <Text fontSize={typography.size.body} fontWeight="800" color="$color">
                  {pod.title}
                </Text>
                <Text fontSize={typography.size.min} color="$muted">
                  {line}
                </Text>
                {arrived ? (
                  <Text fontSize={typography.size.min} fontWeight="700" color="$success">
                    {arrived}
                  </Text>
                ) : null}
              </YStack>
              <MaterialIcons name="chevron-right" size={24} color={primary} />
            </XStack>
          </RiseItem>
        );
      })}
    </YStack>
  );
}
