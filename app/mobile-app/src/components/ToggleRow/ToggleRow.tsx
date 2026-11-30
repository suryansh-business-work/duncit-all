import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { AppSwitch } from '@/components/AppSwitch';

export interface ToggleRowProps {
  label: string;
  /** What the switch changes, under the label — the twin of MUI's FormControlLabel caption. */
  hint?: string;
  /** Drawn right after the label — an InfoTip that says why the setting exists. */
  labelAccessory?: ReactNode;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testID: string;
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
  labelAccessory,
  value,
  onChange,
  disabled = false,
  testID,
}: Readonly<ToggleRowProps>) {
  // Shrinks beside an accessory so a long label wraps instead of pushing it off.
  const labelText = (
    <Text flexShrink={labelAccessory ? 1 : undefined} fontSize={15} fontWeight="500" color="$color">
      {label}
    </Text>
  );
  return (
    <XStack
      testID={testID}
      alignItems="center"
      gap={12}
      minHeight={48}
      opacity={disabled ? 0.5 : 1}
    >
      <YStack flex={1} gap={2}>
        {labelAccessory ? (
          <XStack alignItems="center" gap={6}>
            {labelText}
            {labelAccessory}
          </XStack>
        ) : (
          labelText
        )}
        {hint ? (
          <Text fontSize={12} color="$muted">
            {hint}
          </Text>
        ) : null}
      </YStack>
      <AppSwitch
        testID={`${testID}-switch`}
        aria-label={label}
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
