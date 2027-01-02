import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { toDigits } from '@duncit/regex';
import type { TextInputProps } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack } from 'tamagui';

import { FIELD_HEIGHT, FIELD_RADIUS, Field } from '@/components/Field';
import { FieldFocusContext } from '@/components/FormTextField/FieldFocusContext';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { trackFormField } from '@/services/product-analytics';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

/** The RN TextInput props the auth forms pass through (Tamagui's <Input> styles
 * the rest); spreading the full TextInputProps clashes with Tamagui's typing. */
type PassthroughProps = Pick<
  TextInputProps,
  | 'placeholder'
  | 'autoCapitalize'
  | 'keyboardType'
  | 'autoComplete'
  | 'textContentType'
  | 'secureTextEntry'
  | 'maxLength'
  | 'multiline'
  | 'numberOfLines'
  | 'editable'
  | 'returnKeyType'
  | 'submitBehavior'
>;

export interface FormTextFieldProps<T extends FieldValues> extends PassthroughProps {
  control: Control<T>;
  name: Path<T>;
  label: string;
  /** When true, appends a red `*` after the label to mark the field as required. */
  required?: boolean;
  /** Muted helper text shown below the field when there is no error (mirrors MUI helperText). */
  hint?: string;
  /**
   * An error the FORM does not know about — a server answer such as "already
   * registered" from a debounced check. Rendered exactly like a Zod message,
   * beneath a validation error when both exist (mirrors mWeb's RhfTextField).
   */
  errorText?: string;
  /** Enter was pressed, on the phone's keyboard or on a connected one (a Bluetooth barcode scanner). */
  onSubmitEditing?: () => void;
  /** Trailing control rendered on the label line, right-aligned. */
  labelAction?: ReactNode;
  /**
   * Keep only digits in what the field stores.
   *
   * `keyboardType` is a request, not a rule — a hardware keyboard, a paste and
   * an autofill all get past it — so a number-only box strips on change rather
   * than objecting afterwards. The stripping itself is `toDigits` from
   * @duncit/regex, the same rule the Zod schema then checks the length of.
   */
  digitsOnly?: boolean;
  /**
   * Store what is typed through this mask instead — a passcode grouped
   * `XXXX-XXXX-…` as it is printed, say. Takes precedence over `digitsOnly`;
   * the mask itself lives with the shared schema it feeds (mirrors mWeb's
   * RhfTextField).
   */
  format?: (value: string) => string;
}

/** What a typed value is stored as: the caller's mask, else digits only, else as typed. */
function storedValue(
  text: string,
  format: ((value: string) => string) | undefined,
  digitsOnly: boolean | undefined,
): string {
  if (format) return format(text);
  return digitsOnly ? toDigits(text) : text;
}

/**
 * Themed, react-hook-form-bound text input built on Tamagui's <Input>. The
 * shared <Field> renders the label-on-top + helper/error line, so this field
 * looks identical to every other labelled input. Secure fields get a built-in
 * show/hide eye toggle, and the placeholder colour is pinned to the theme's
 * muted token so it stays legible in dark mode.
 */
export function FormTextField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  hint,
  errorText,
  labelAction,
  digitsOnly,
  format,
  secureTextEntry,
  editable,
  ...inputProps
}: Readonly<FormTextFieldProps<T>>) {
  const { field, fieldState } = useController({ control, name });
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const focusName = useContext(FieldFocusContext);
  const errorMessage = fieldState.error?.message ?? errorText;
  const hasError = !!errorMessage;
  const isSecure = !!secureTextEntry;
  const masked = isSecure && !visible;
  // Tamagui's WEB <Input> destructures `secureTextEntry` away with the rest of
  // the native-only props, so it never reaches the host <input> and Native Web
  // rendered every password in clear text — the eye toggled its icon and
  // nothing else. `type` is the prop the web build forwards; the native build
  // reads it too (mapping `password` back to secureTextEntry), so the pair
  // below masks on both platforms.
  const maskType = masked ? 'password' : undefined;
  const toggleLabel = visible ? t('mweb.auth.hidePassword') : t('mweb.auth.showPassword');
  // Form metadata for the clickstream (only while its switch is on): the field's name, never its value.
  const invalid = Boolean(fieldState.error);
  useEffect(() => {
    if (invalid) trackFormField('invalid', name);
  }, [invalid, name]);

  return (
    <Field
      label={label}
      required={required}
      error={errorMessage}
      hint={hint}
      labelAction={labelAction}
      testID={name}
    >
      <XStack position="relative" alignItems="center">
        <Input
          flex={1}
          testID={`field-${name}`}
          autoFocus={focusName === name}
          // Tamagui's native Input reads this and drops the web-only `autoFocus`.
          autoFocusNative={focusName === name}
          size="$4"
          minHeight={FIELD_HEIGHT}
          borderRadius={FIELD_RADIUS}
          paddingHorizontal={16}
          backgroundColor="$surface"
          color="$color"
          placeholderTextColor="$muted"
          borderColor={hasError ? '$danger' : '$borderColor'}
          focusStyle={{ borderColor: hasError ? '$danger' : '$primary', borderWidth: 1.5 }}
          paddingRight={isSecure ? 44 : undefined}
          // A saved number (a price, a stock count) shows too: the box only draws text.
          value={field.value == null ? '' : String(field.value)}
          onChangeText={(text) => field.onChange(storedValue(text, format, digitsOnly))}
          onFocus={() => trackFormField('focus', name)}
          onBlur={() => {
            field.onBlur();
            trackFormField('blur', name, Boolean(field.value));
          }}
          secureTextEntry={masked}
          type={maskType}
          aria-label={label}
          // Web reads these off the host <input>; native hears "required" from
          // the FieldLabel and the error through Field's announcement.
          aria-required={required}
          aria-invalid={hasError}
          // Tamagui's <Input> recomputes `editable` as `!disabled && !readOnly`
          // *after* spreading incoming props, so a passed `editable` never
          // reaches the host TextInput. Translate it to the prop it honours.
          readOnly={editable === false}
          {...inputProps}
        />
        {isSecure ? (
          <XStack
            hitSlop={hitSlopFor(40)}
            testID={`toggle-${name}`}
            role="button"
            aria-label={toggleLabel}
            tabIndex={0}
            onPress={() => setVisible((v) => !v)}
            position="absolute"
            right={4}
            top={0}
            bottom={0}
            width={40}
            zIndex={1}
            alignItems="center"
            justifyContent="center"
            pressStyle={PRESS_STYLE.inline}
          >
            <MaterialIcons
              name={visible ? 'visibility-off' : 'visibility'}
              size={20}
              color={muted}
            />
          </XStack>
        ) : null}
      </XStack>
    </Field>
  );
}
