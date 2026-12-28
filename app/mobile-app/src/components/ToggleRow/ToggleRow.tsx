import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { AppSwitch } from '@/components/AppSwitch';

export interface ToggleRowProps {
  label: string;
  /** What the switch changes, under the label — the twin of MUI's FormControlLabel caption. */
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** What a screen reader calls the switch when the label alone repeats down a list. */
  switchLabel?: string;
  testID: string;
  /** Beside the label, e.g. an ⓘ with the longer explanation. */
  labelAction?: ReactNode;
}

/**
 * A labelled on/off row — the Tamagui stand-in for MUI's `<Switch>` inside a
 * `FormControlLabel` (rule 27). Every settings-style toggle in the app renders
 * through this one row so the label weight, the hint and the switch colour
 * cannot drift between screens (rule 34).
 */
export function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled = false,
  switchLabel = label,
  testID,
  labelAction,
}: Readonly<ToggleRowProps>) {
  return (
    <XStack
      testID={testID}
      alignItems="center"
      gap={12}
      minHeight={48}
      opacity={disabled ? 0.5 : 1}
    >
      <YStack flex={1} gap={2}>
        <XStack alignItems="center" gap={6}>
          <Text fontSize={15} fontWeight="500" color="$color" flexShrink={1}>
            {label}
          </Text>
          {labelAction}
        </XStack>
        {hint ? (
          <Text fontSize={12} color="$muted">
            {hint}
          </Text>
        ) : null}
      </YStack>
      <AppSwitch
        testID={`${testID}-switch`}
        aria-label={switchLabel}
        // The caption under the label is what the switch changes — read it
        // with the switch rather than as a stray line after it.
        accessibilityHint={hint}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      />
    </XStack>
  );
}
