import type { ComponentProps } from 'react';
import { MEDIA_SCRIM } from '@duncit/utils';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** The dark translucent disc every control over a reel sits on — a black scrim
 * over media, legible on any frame in either theme. */
export const REEL_SCRIM = MEDIA_SCRIM.control;

interface ExploreActionButtonProps {
  icon: IconName;
  /** The accessible name (and the More-menu text). */
  label: string;
  /** Count drawn under the disc (join spots, likes, comments). Label-only
   * actions (save, share, open) carry no caption — the icon says it. */
  caption?: string;
  onPress: () => void;
  active?: boolean;
  loading?: boolean;
  /** Drawn as unavailable yet still pressable — the press explains why. */
  dimmed?: boolean;
  testID?: string;
  /** Optional separate press on the caption (e.g. like count → who-liked list). */
  onLabelPress?: () => void;
}

/** A round dark disc over the reel, coral while active, with an optional count
 * under it — the reels' right-side rail. mWeb twin: ExploreActionButton. */
export function ExploreActionButton({
  icon,
  label,
  caption,
  onPress,
  active,
  loading,
  dimmed,
  testID,
  onLabelPress,
}: Readonly<ExploreActionButtonProps>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  // The count is its own button when it opens something (who liked): a
  // pressable nested in the disc's button is hidden from VoiceOver (4.1.2).
  const countA11y = onLabelPress
    ? ({
        role: 'button',
        tabIndex: 0,
        'aria-label': t('mweb.a11y.seeLikes', { vars: { count: caption ?? '' } }),
      } as const)
    : {};
  return (
    <YStack alignItems="center" gap={3}>
      <YStack
        testID={testID}
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-disabled={dimmed || undefined}
        onPress={onPress}
        opacity={dimmed ? 0.5 : 1}
        width={44}
        height={44}
        borderRadius={22}
        alignItems="center"
        justifyContent="center"
        backgroundColor={active ? '$accent' : REEL_SCRIM}
        pressStyle={PRESS_STYLE.row}
      >
        {loading ? (
          <Spinner color={onPrimary} />
        ) : (
          <MaterialIcons name={icon} size={22} color={onPrimary} />
        )}
      </YStack>
      {caption ? (
        <Text
          pressStyle={PRESS_STYLE.inline}
          testID={onLabelPress ? `${testID}-count` : undefined}
          {...countA11y}
          // No reach upward: the disc sits 3px above, and a tap on it must stay
          // the disc's own action.
          hitSlop={{ top: 3, bottom: 8, left: 8, right: 8 }}
          onPress={onLabelPress}
          fontSize={11}
          fontWeight="600"
          paddingHorizontal={6}
          borderRadius={999}
          overflow="hidden"
          backgroundColor={MEDIA_SCRIM.text}
          color="$onPrimary"
        >
          {caption}
        </Text>
      ) : null}
    </YStack>
  );
}
