import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { neutral, radii, spacing, typography } from '@duncit/auth-tokens';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { livePlace, type LiveRoleGroup } from '@/utils/live-roles';

import { ROLE_META } from './liveRoleMeta';

const DISC = 40;
const COMPACT_DISC = 28;

interface Props {
  group: LiveRoleGroup;
  compact: boolean;
  onPress: () => void;
}

/**
 * One role's live strip: what it is, which pod, and how many have arrived. Two
 * or more pods under one role read as a count, and open as a list.
 */
export function LiveRoleCard({ group, compact, onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { accent, muted } = useThemeColors();
  const meta = ROLE_META[group.role];
  const label = t(meta.labelKey);
  const pod = group.pods[0]!;
  const single = group.pods.length === 1;
  const title = single
    ? pod.title
    : t('mweb.liveRoles.eventCount', { vars: { count: group.pods.length } });
  const detail = single
    ? [formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ')
    : '';
  // A guest is not shown who else has arrived.
  const count =
    single && group.role !== 'ticket'
      ? t('mweb.liveRoles.presentShort', {
          vars: { present: pod.attended_count, total: pod.guest_count },
        })
      : '';
  const disc = compact ? COMPACT_DISC : DISC;

  return (
    <XStack
      testID={`live-card-${group.role}`}
      role="button"
      tabIndex={0}
      aria-label={[label, title, detail, count].filter(Boolean).join(', ')}
      onPress={onPress}
      // Cards side by side share the tallest one's height.
      flexGrow={1}
      alignItems="center"
      gap={spacing.md}
      minHeight={TOUCH_TARGET}
      paddingHorizontal={spacing.md}
      paddingVertical={compact ? spacing.sm : spacing.md}
      borderRadius={radii.lg}
      borderWidth={1}
      borderColor="$borderColor"
      backgroundColor="$surface"
      shadowColor={neutral[900]}
      shadowOpacity={0.14}
      shadowRadius={12}
      shadowOffset={{ width: 0, height: 6 }}
      elevation={6}
      pressStyle={PRESS_STYLE.surface}
    >
      <YStack
        width={disc}
        height={disc}
        borderRadius={radii.pill}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$soft"
      >
        <MaterialIcons name={meta.icon} size={compact ? 16 : 20} color={accent} />
      </YStack>
      <YStack flex={1}>
        {compact ? null : (
          <Text fontSize={typography.size.min} fontWeight="600" color="$accent" numberOfLines={1}>
            {label}
          </Text>
        )}
        <Text fontSize={typography.size.body} fontWeight="600" color="$color" numberOfLines={1}>
          {title}
        </Text>
        {compact || !detail ? null : (
          <Text fontSize={typography.size.hint} color="$muted" numberOfLines={1}>
            {detail}
          </Text>
        )}
      </YStack>
      {count ? (
        <Text
          testID={`live-card-${group.role}-count`}
          fontSize={typography.size.body}
          fontWeight="700"
          color="$color"
        >
          {count}
        </Text>
      ) : null}
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
