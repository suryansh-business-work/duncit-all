import { useState } from 'react';
import { Input, Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { toDigits } from '@duncit/regex';

/** Every Duncit code is six digits. */
export const CODE_LENGTH = 6;
const POSITIONS = Array.from({ length: CODE_LENGTH }, (_, position) => position);
const BOX_HEIGHT = 56;

interface Props {
  value: string;
  /** Called with digits only, never more than a code's worth. */
  onChange: (digits: string) => void;
  /** The name a screen reader gives the one real input. */
  label: string;
  hasError: boolean;
}

/**
 * Six boxes drawn over ONE input. A single field is what lets the phone offer
 * the code from the message, take a paste, and be read out as one control.
 */
export function OtpBoxes({ value, onChange, label, hasError }: Readonly<Props>) {
  const [focused, setFocused] = useState(false);
  const caret = Math.min(value.length, CODE_LENGTH - 1);

  return (
    <XStack testID="otp-boxes" gap={8}>
      {POSITIONS.map((position) => {
        const active = focused && position === caret;
        let edge = active ? '$primary' : '$inputBorder';
        if (hasError) edge = '$danger';
        return (
          <YStack
            key={position}
            testID={`otp-box-${position}`}
            flex={1}
            height={BOX_HEIGHT}
            borderRadius={radii.lg}
            borderWidth={active ? 2 : 1}
            borderColor={edge}
            backgroundColor="$surface"
            alignItems="center"
            justifyContent="center"
          >
            <Text fontSize={22} fontWeight="700" color="$color">
              {value.charAt(position)}
            </Text>
          </YStack>
        );
      })}
      <Input
        testID="field-otp"
        unstyled
        position="absolute"
        top={0}
        left={0}
        right={0}
        bottom={0}
        // Invisible, not absent: an input at zero opacity cannot take focus on iOS.
        opacity={0.02}
        color="transparent"
        caretHidden
        autoFocus
        aria-label={label}
        aria-invalid={hasError}
        value={value}
        onChangeText={(text) => onChange(toDigits(text).slice(0, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
      />
    </XStack>
  );
}
