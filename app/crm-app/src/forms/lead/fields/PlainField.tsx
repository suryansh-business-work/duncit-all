import { useId } from 'react';
import { Input, Label, Text, TextArea, YStack } from 'tamagui';

interface Props {
  label: string;
  value: string;
  onChange: (text: string) => void;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  testID: string;
}

/** A labelled text box that is not a form field of its own (one custom field inside the lead's custom values). */
export function PlainField({
  label,
  value,
  onChange,
  hint,
  placeholder,
  required = false,
  multiline = false,
  keyboardType = 'default',
  testID,
}: Readonly<Props>) {
  const id = useId();
  const shared = {
    id,
    value,
    onChangeText: onChange,
    placeholder,
    placeholderTextColor: '$muted',
    borderColor: '$inputBorder',
    'aria-label': label,
    'aria-required': required,
    testID,
  } as const;
  return (
    <YStack gap="$1">
      <Label htmlFor={id} fontWeight="600">
        {required ? `${label} *` : label}
      </Label>
      {multiline ? (
        <TextArea {...shared} minHeight={110} />
      ) : (
        <Input {...shared} keyboardType={keyboardType} />
      )}
      {hint ? (
        <Text color="$muted" fontSize="$2">
          {hint}
        </Text>
      ) : null}
    </YStack>
  );
}
