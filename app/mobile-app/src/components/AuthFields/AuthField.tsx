import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { AccessibilityInfo, type TextInputProps } from 'react-native';
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';
import { auth, radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { FieldErrorText } from '@/components/Field';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { trackFormField } from '@/services/product-analytics';

const ROW_HEIGHT = auth.fieldHeight;
/** The bar on the focused (or refused) row's left edge. */
const BAR_WIDTH = 4;
const BAR_INSET = 12;
/** A full touch target for the show/hide eye. */
const EYE = 44;

type PassthroughProps = Pick<
  TextInputProps,
  | 'autoCapitalize'
  | 'autoComplete'
  | 'autoCorrect'
  | 'keyboardType'
  | 'maxLength'
  | 'returnKeyType'
  | 'textContentType'
>;

export interface AuthFieldProps<T extends FieldValues> extends PassthroughProps {
  control: Control<T>;
  name: Path<T>;
  label: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  /** Drawn between the icon and the box (a dial code). */
  prefix?: ReactNode;
  /** Drawn at the end of the row (a tick for "free to use"). */
  trailing?: ReactNode;
  /** A line under the row while nothing is wrong. */
  hint?: string;
  hintTone?: 'muted' | 'success';
  /** A refusal the form does not know about (a server answer). */
  errorText?: string;
  secureTextEntry?: boolean;
  onSubmitEditing?: () => void;
}

/**
 * One row of the auth card: a leading icon, the value, and what is wrong with
 * it underneath. The label is the placeholder and the screen-reader name, so the
 * row keeps one height empty, typed or refused. The focused row lifts onto the
 * soft ground with a bar on its edge; a refused one carries the bar in danger ink.
 */
export function AuthField<T extends FieldValues>({
  control,
  name,
  label,
  icon,
  prefix,
  trailing,
  hint,
  hintTone = 'muted',
  errorText,
  secureTextEntry = false,
  ...inputProps
}: Readonly<AuthFieldProps<T>>) {
  const { field, fieldState } = useController({ control, name });
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const error = fieldState.error?.message ?? errorText;
  const masked = secureTextEntry && !visible;

  // A native screen reader never hears text that appears away from its focus.
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  let ink = focused ? colors.color : colors.muted;
  if (error) ink = colors.danger;

  let message: ReactNode = null;
  if (error) {
    message = <FieldErrorText testID={`${name}-error`}>{error}</FieldErrorText>;
  } else if (hint) {
    message = (
      <Text
        testID={`${name}-hint`}
        fontSize={12}
        color={hintTone === 'success' ? '$success' : '$muted'}
      >
        {hint}
      </Text>
    );
  }

  return (
    <YStack testID={name} backgroundColor={focused ? '$soft' : 'transparent'}>
      <XStack
        minHeight={ROW_HEIGHT}
        alignItems="center"
        gap={12}
        paddingLeft={16}
        paddingRight={12}
      >
        {focused || error ? (
          <YStack
            testID={`focus-${name}`}
            position="absolute"
            left={0}
            top={BAR_INSET}
            bottom={BAR_INSET}
            width={BAR_WIDTH}
            borderTopRightRadius={radii.sm}
            borderBottomRightRadius={radii.sm}
            backgroundColor={error ? '$danger' : '$color'}
          />
        ) : null}
        <MaterialIcons name={icon} size={20} color={ink} />
        {prefix}
        <Input
          testID={`field-${name}`}
          unstyled
          flex={1}
          minWidth={0}
          minHeight={ROW_HEIGHT}
          paddingVertical={0}
          placeholder={label}
          placeholderTextColor={error ? '$danger' : '$muted'}
          fontSize={16}
          fontWeight="600"
          color="$color"
          aria-label={label}
          aria-invalid={Boolean(error)}
          value={String(field.value ?? '')}
          onChangeText={field.onChange}
          onFocus={() => {
            setFocused(true);
            trackFormField('focus', name);
          }}
          onBlur={() => {
            setFocused(false);
            field.onBlur();
            trackFormField('blur', name, Boolean(field.value));
          }}
          secureTextEntry={masked}
          // The web build forwards `type`, not `secureTextEntry`.
          type={masked ? 'password' : undefined}
          {...inputProps}
        />
        {trailing}
        {secureTextEntry ? (
          <XStack
            testID={`toggle-${name}`}
            role="button"
            aria-label={visible ? t('mweb.auth.hidePassword') : t('mweb.auth.showPassword')}
            tabIndex={0}
            onPress={() => setVisible((v) => !v)}
            width={EYE}
            height={EYE}
            alignItems="center"
            justifyContent="center"
            pressStyle={PRESS_STYLE.inline}
          >
            <MaterialIcons
              name={visible ? 'visibility-off' : 'visibility'}
              size={20}
              color={colors.muted}
            />
          </XStack>
        ) : null}
      </XStack>
      {message ? (
        <YStack paddingLeft={50} paddingRight={12} paddingBottom={8}>
          {message}
        </YStack>
      ) : null}
    </YStack>
  );
}
