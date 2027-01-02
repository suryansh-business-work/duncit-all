import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { neutral, radii, spacing, typography } from '@duncit/auth-tokens';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { LiveRoleGroup } from '@/utils/live-roles';

import { liveCardText } from './liveCardText';
import { LiveDot } from './LiveDot';
import { LiveThumb } from './LiveThumb';

const THUMB = 50;
const ACTION = 48;
const COMPACT = 32;
const SHADOW_OFFSET = { width: 0, height: 4 };

interface Props {
  group: LiveRoleGroup;
  compact: boolean;
  onPress: () => void;
}

/**
 * One role's live strip: the pod's picture, what is live, and the way in. Two or
 * more pods under one role read as a count, and open as a list. While the page
 * is read it keeps only the picture, the name and the button.
 */
export function LiveRoleCard({ group, compact, onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { onPrimary } = useThemeColors();
  const text = liveCardText(group, { t, formatTime, now: Date.now() });
  const action = compact ? COMPACT : ACTION;

  return (
    <XStack
      testID={`live-card-${group.role}`}
      role="button"
      tabIndex={0}
      aria-label={[text.line, text.title, text.sub].filter(Boolean).join(', ')}
      onPress={onPress}
      // Cards side by side share the tallest one's height.
      flexGrow={1}
      alignItems="center"
      gap={spacing.md}
      minHeight={TOUCH_TARGET}
      paddingHorizontal={compact ? spacing.sm : spacing.md}
      paddingVertical={compact ? spacing.sm : spacing.lg}
      borderRadius={radii.lg}
      backgroundColor="$surface"
      shadowColor={neutral[900]}
      shadowOpacity={0.16}
      shadowRadius={14}
      shadowOffset={SHADOW_OFFSET}
      elevation={6}
      pressStyle={PRESS_STYLE.surface}
    >
      <LiveThumb url={group.pods[0]!.image_url} size={compact ? COMPACT : THUMB} />
      <YStack flex={1} minWidth={0}>
        {compact ? null : (
          <XStack alignItems="center" gap={spacing.xs}>
            <LiveDot />
            <Text
              fontSize={typography.size.min}
              lineHeight={15}
              fontWeight="700"
              color="$success"
              numberOfLines={1}
            >
              {text.line}
            </Text>
          </XStack>
        )}
        <Text
          fontSize={typography.size.body}
          lineHeight={19}
          fontWeight="800"
          color="$color"
          numberOfLines={1}
        >
          {text.title}
        </Text>
        {compact || !text.sub ? null : (
          <Text fontSize={typography.size.min} lineHeight={15} color="$muted" numberOfLines={1}>
            {text.sub}
          </Text>
        )}
      </YStack>
      <YStack
        testID={`live-card-${group.role}-action`}
        width={action}
        height={action}
        borderRadius={radii.lg}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$primary"
      >
        {text.action ? (
          <Text
            fontSize={compact ? typography.size.min : typography.size.hint}
            fontWeight="800"
            color={onPrimary}
          >
            {text.action}
          </Text>
        ) : (
          <MaterialIcons name="qr-code-2" size={compact ? 18 : 26} color={onPrimary} />
        )}
      </YStack>
    </XStack>
  );
}
