import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  title: string;
  /** Sits right after the title's words (an ⓘ about the section). */
  titleAfter?: ReactNode;
  /** Right-hand link text, e.g. "See all". Needs `onAction`. */
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
  /** testID / accessible name of the action itself, where a screen already
   * addresses its "See all" (e.g. `previous-pods-see-all`). */
  actionTestID?: string;
  actionAriaLabel?: string;
}

/**
 * A section's title row: the title on the left, an optional accent "See all"
 * on the right with a chevron — the Home design standard (19px bold title,
 * 14px link). One look for every rail and list on every screen. mWeb twin:
 * components/SectionHeader.
 */
export function SectionHeader({
  title,
  titleAfter,
  actionLabel,
  onAction,
  testID,
  actionTestID,
  actionAriaLabel,
}: Readonly<Props>) {
  const { accent } = useThemeColors();
  return (
    <XStack testID={testID} alignItems="center" justifyContent="space-between" gap={8}>
      <XStack flexShrink={1} alignItems="center" gap={8}>
        {/* `role`, not `accessibilityRole`: Tamagui's web build forwards the
            RN-only prop to the DOM untouched, so Native Web lost the heading. */}
        <Text
          testID={testID ? `${testID}-title` : undefined}
          role="heading"
          flexShrink={1}
          fontSize={19}
          fontWeight="700"
          letterSpacing={-0.2}
          color="$color"
          numberOfLines={1}
        >
          {title}
        </Text>
        {titleAfter}
      </XStack>
      {actionLabel && onAction ? (
        <XStack
          testID={actionTestID}
          role="button"
          aria-label={actionAriaLabel ?? actionLabel}
          tabIndex={0}
          onPress={onAction}
          pressStyle={PRESS_STYLE.inline}
          hitSlop={10}
          minHeight={44}
          alignItems="center"
          gap={2}
        >
          <Text fontSize={14} fontWeight="600" color="$accent">
            {actionLabel}
          </Text>
          <MaterialIcons name="chevron-right" size={18} color={accent} />
        </XStack>
      ) : null}
    </XStack>
  );
}
