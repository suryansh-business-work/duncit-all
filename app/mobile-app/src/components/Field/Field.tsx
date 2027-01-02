import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';

import { Reveal } from '@/animations/Reveal';
import { FieldLabel } from './FieldLabel';
import { FieldErrorText } from './fieldErrors';

export interface FieldProps {
  /** The field label, rendered above the control (label on top, input below). */
  label: string;
  /** When true, appends a red `*` after the label to mark the field as required. */
  required?: boolean;
  /** The control this field labels — a Tamagui `<Input>`, stepper, chips, etc. */
  children: ReactNode;
  /** Muted helper shown below when there is no error (mirrors MUI helperText). */
  hint?: string;
  /** Puts the hint between the label and the control, where it is read first. */
  hintAbove?: boolean;
  /** Validation error shown below; takes precedence over `hint`. */
  error?: string;
  /** Base id for the label/helper test ids (`${testID}-label` / `-error` / `-hint`). */
  testID?: string;
  /** Vertical gap between the label, control and helper. */
  gap?: number;
  /** Trailing control rendered on the label line, right-aligned (e.g. a
   * "Suggested Price" link). Omitted, the label keeps its plain layout. */
  labelAction?: ReactNode;
}

/**
 * The one label-on-top field wrapper every mobile form control uses. Renders the
 * label above the control and a helper/error line below, so labels look and
 * behave identically across the app. Search bars and message composers stay
 * label-less on screen and instead carry an `aria-label` on their input.
 */
export function Field({
  label,
  required,
  children,
  hint,
  hintAbove = false,
  error,
  testID,
  gap = 8,
  labelAction,
}: Readonly<FieldProps>) {
  // A native screen reader never hears text that appears away from its focus,
  // so a new validation message is spoken as it lands (WCAG 4.1.3). On web the
  // `alert` role below does the same job and this call is a no-op.
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  const hintText = hint ? (
    <Text fontSize={12} color="$muted" testID={testID ? `${testID}-hint` : undefined}>
      {hint}
    </Text>
  ) : null;
  let helper: ReactNode = hintAbove ? null : hintText;
  if (error) {
    helper = (
      <Reveal>
        <FieldErrorText testID={testID ? `${testID}-error` : undefined}>{error}</FieldErrorText>
      </Reveal>
    );
  }

  const fieldLabel = <FieldLabel label={label} required={required} testID={testID} />;

  return (
    <YStack gap={gap}>
      {labelAction ? (
        <XStack alignItems="center" justifyContent="space-between" gap={8}>
          {fieldLabel}
          {labelAction}
        </XStack>
      ) : (
        fieldLabel
      )}
      {hintAbove ? hintText : null}
      {children}
      {helper}
    </YStack>
  );
}
