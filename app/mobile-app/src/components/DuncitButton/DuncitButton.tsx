import type { ReactNode } from 'react';
import { Spinner, Text, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  buttonSpec,
  PRESS_STYLE,
  TOUCH_TARGET,
  type ButtonSize,
  type ButtonTone,
  type ButtonVariant,
} from '@duncit/buttons-native';

import { trackPress } from '@/services/product-analytics';

const SHADOW_OFFSET = { width: 0, height: 8 };

export interface DuncitButtonProps {
  label: string;
  onPress: () => void;
  /** How it is painted. `solid` for the one thing the screen is for. */
  variant?: ButtonVariant;
  /** What it means. */
  tone?: ButtonTone;
  size?: ButtonSize;
  disabled?: boolean;
  /** Still the button you just pressed — it keeps its colour and stops taking input. */
  loading?: boolean;
  fullWidth?: boolean;
  /** A lifted CTA — the glow the app has always had under its primary action. */
  elevated?: boolean;
  icon?: ReactNode;
  iconAfter?: ReactNode;
  testID?: string;
  /** A corner radius for a screen whose boxes are not pills (the sign-in card). */
  radius?: number;
  /**
   * The name a screen reader announces when the visible label alone is
   * ambiguous (a row of "Edit" buttons). Must START with `label` (WCAG 2.5.3
   * Label in Name) — voice-control users say what they see. Defaults to `label`.
   */
  accessibilityLabel?: string;
  /** What a press does, read after the name — only when the result is not obvious. */
  accessibilityHint?: string;
}

/**
 * Every button in the app.
 *
 * The MUI twin is `DuncitButton` in `@duncit/buttons`, and both spend the same
 * numbers: sizes, tones and the press recipe all come out of `buttonSpec` in
 * `@duncit/buttons-native`. Rule 27 is about mWeb and native looking like one
 * product — which they cannot if each app re-decides what a pressed button is,
 * which is how the app ended up with six different pressed opacities and ~20
 * near-identical local button components.
 *
 * Rule 40 keeps the Tamagui view here rather than in the package: the app
 * compiles a linked package from its own source and resolves nothing from
 * `packages/<name>/` in CI, so a package it imports may not import `tamagui`.
 */
export function DuncitButton({
  label,
  onPress,
  variant = 'solid',
  tone = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  elevated = false,
  icon,
  iconAfter,
  testID,
  accessibilityLabel,
  accessibilityHint,
  radius,
}: Readonly<DuncitButtonProps>) {
  const spec = buttonSpec({ variant, tone, size, disabled, loading, fullWidth });
  // `sm` draws 36 tall; the touchable area still reaches the 44pt target.
  const hitSlop = Math.max(0, (TOUCH_TARGET - spec.height) / 2);
  // Every press is a product-analytics click, named by the test id and the label people see.
  const press = () => {
    trackPress({ id: testID, name: label, type: 'button' });
    onPress();
  };
  const pressed = spec.interactive
    ? { ...PRESS_STYLE[spec.intent], backgroundColor: spec.pressBackgroundColor }
    : undefined;

  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      aria-busy={loading}
      aria-disabled={!spec.interactive}
      // tabIndex 0 is what makes Tamagui mark the view `accessible` on native —
      // without it VoiceOver skips the button and reads its label as loose
      // text. On web it puts the button in the tab order.
      tabIndex={0}
      hitSlop={hitSlop}
      disabled={!spec.interactive}
      onPress={spec.interactive ? press : undefined}
      alignItems="center"
      justifyContent="center"
      gap={spec.gap}
      width={spec.width}
      // A floor, not a fixed height: a label that wraps (a narrow screen, a
      // large font) grows the button instead of spilling out of it.
      minHeight={spec.height}
      paddingVertical={spacing.xs}
      paddingHorizontal={spec.paddingHorizontal}
      borderRadius={radius ?? spec.borderRadius}
      borderWidth={spec.borderWidth}
      borderColor={spec.borderColor}
      backgroundColor={spec.backgroundColor}
      opacity={spec.opacity}
      shadowColor={elevated ? spec.backgroundColor : undefined}
      shadowOpacity={elevated && spec.interactive ? 0.35 : 0}
      shadowRadius={elevated ? 14 : 0}
      shadowOffset={SHADOW_OFFSET}
      pressStyle={pressed}
      hoverStyle={pressed}
      focusStyle={{ outlineColor: spec.borderColor, outlineWidth: 2, outlineStyle: 'solid' }}
    >
      {loading ? (
        <Spinner color={spec.color} testID={testID ? `${testID}-spinner` : undefined} />
      ) : (
        <>
          {icon}
          <Text
            color={spec.color}
            fontSize={spec.fontSize}
            fontWeight="600"
            flexShrink={1}
            textAlign="center"
          >
            {label}
          </Text>
          {iconAfter}
        </>
      )}
    </XStack>
  );
}
