import { useEffect, useId, useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Input, Label, Text, TextArea, XStack, YStack, useTheme } from 'tamagui';

import { RADII } from '@/constants/design';
import { trackFormField } from '@/services/product-analytics';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  hint?: string;
  placeholder?: string;
  secure?: boolean;
  multiline?: boolean;
  keyboardType?: 'default' | 'decimal-pad' | 'email-address' | 'number-pad' | 'phone-pad' | 'url';
  autoComplete?: 'email' | 'password' | 'one-time-code' | 'off';
  /**
   * 'pill' is the portal login card's field: rounded, an icon in front, the
   * label as the placeholder (still read out as the field's name).
   */
  variant?: 'boxed' | 'pill';
  icon?: keyof typeof MaterialIcons.glyphMap;
  /**
   * A number field: the value is a number (NaN while unreadable, so the schema's
   * message shows), or null when emptied if `nullable`.
   */
  numeric?: { nullable?: boolean };
  /** The longest text the box takes. */
  maxLength?: number;
  /** Marks the label, as the portal does; the schema is what enforces it. */
  required?: boolean;
  /** A control beside the label (a boxed field's mic). */
  labelAction?: ReactNode;
  /** A control inside the field's end, e.g. show/hide password. */
  trailing?: ReactNode;
  testID?: string;
}

/** What is typed as it is: an address, a link. */
const NO_CAPITALS = new Set<string>(['email-address', 'url']);

/** What a field shows for its value: text as is, a number as digits, nothing for none. */
const fieldText = (value: unknown): string => {
  if (typeof value === 'string') return value;
  return typeof value === 'number' && !Number.isNaN(value) ? String(value) : '';
};

/** Typed digits to a number: blank is null (when allowed) or NaN, so a required number is refused. */
const toNumber = (text: string, nullable?: boolean): number | null => {
  if (text.trim() === '') return nullable ? null : Number.NaN;
  return Number(text);
};

/**
 * A react-hook-form text box with its label, hint and field error — announced
 * to screen readers, and tied to its label for touch and TalkBack alike.
 */
export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  placeholder,
  secure,
  multiline,
  keyboardType = 'default',
  autoComplete = 'off',
  variant = 'boxed',
  icon,
  trailing,
  labelAction,
  numeric,
  maxLength,
  required = false,
  testID,
}: Readonly<Props<T>>) {
  const theme = useTheme();
  const { field, fieldState } = useController({ control, name });
  // A number as it was typed: "7." is already 7, and losing the point would make 7.5 impossible.
  const [typed, setTyped] = useState('');
  const value =
    numeric && typed !== '' && Number(typed) === field.value ? typed : fieldText(field.value);
  // Unique per field on screen: two forms with a field of the same name (one per
  // AI prompt, say) gave two inputs one id, which React Native warns about.
  const id = `field-${name}-${useId()}`;
  const error = fieldState.error?.message;
  // Form metadata for usage analytics (only while its switch is on): the field's name, never its value.
  const invalid = Boolean(fieldState.error);
  useEffect(() => {
    if (invalid) trackFormField('invalid', name);
  }, [invalid, name]);
  const pill = variant === 'pill';
  const shared = {
    id,
    value,
    onChangeText: numeric
      ? (text: string) => {
          setTyped(text.trim());
          field.onChange(toNumber(text, numeric.nullable));
        }
      : field.onChange,
    onFocus: () => trackFormField('focus', name),
    onBlur: () => {
      field.onBlur();
      trackFormField('blur', name, fieldText(field.value) !== '');
    },
    placeholder: pill ? label : placeholder,
    // The theme's muted text: still 4.5:1 on the field in light and dark mode.
    placeholderTextColor: '$muted',
    'aria-label': label,
    'aria-invalid': Boolean(error),
    'aria-required': required,
    maxLength,
    testID,
  } as const;
  const input = (
    <Input
      {...shared}
      secureTextEntry={secure}
      keyboardType={keyboardType}
      autoComplete={autoComplete}
      autoCapitalize={NO_CAPITALS.has(keyboardType) || secure ? 'none' : 'sentences'}
      {...(pill
        ? { flex: 1, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: '$2' }
        : { borderColor: error ? '$danger' : '$inputBorder' })}
    />
  );
  return (
    <YStack gap="$1">
      {pill ? null : (
        <XStack alignItems="center" justifyContent="space-between" gap="$2">
          <Label htmlFor={id} fontWeight="600" flexShrink={1}>
            {required ? `${label} *` : label}
          </Label>
          {labelAction}
        </XStack>
      )}
      {multiline && !pill ? (
        <TextArea {...shared} minHeight={110} borderColor={error ? '$danger' : '$inputBorder'} />
      ) : null}
      {!multiline && !pill ? input : null}
      {pill ? (
        <XStack
          alignItems="center"
          borderWidth={1}
          borderColor={error ? '$danger' : '$inputBorder'}
          borderRadius={RADII.pill}
          backgroundColor="$surface"
          paddingLeft="$3"
          paddingRight="$1"
        >
          {icon ? (
            <MaterialIcons
              name={icon}
              size={20}
              color={theme.muted?.val}
              accessibilityElementsHidden
            />
          ) : null}
          {input}
          {trailing}
        </XStack>
      ) : null}
      {error ? (
        <Text
          color="$danger"
          fontSize="$2"
          role="alert"
          paddingHorizontal={pill ? '$3' : 0}
          testID={testID ? `${testID}-error` : undefined}
        >
          {error}
        </Text>
      ) : null}
      {!error && hint ? (
        <Text color="$muted" fontSize="$2">
          {hint}
        </Text>
      ) : null}
    </YStack>
  );
}
