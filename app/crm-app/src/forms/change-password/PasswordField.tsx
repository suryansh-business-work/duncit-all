import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { XStack, useTheme } from 'tamagui';

import { TextField } from '@/components/TextField';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  hint?: string;
  testID: string;
}

/** A password box with the button that shows or hides what was typed. */
export function PasswordField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  testID,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <TextField
      control={control}
      name={name}
      label={label}
      hint={hint}
      variant="pill"
      icon="lock-outline"
      secure={!shown}
      autoComplete="password"
      testID={testID}
      trailing={
        <XStack
          role="button"
          aria-label={
            shown
              ? t('shell.profile.security.hidePassword')
              : t('shell.profile.security.showPassword')
          }
          aria-pressed={shown}
          onPress={() => setShown((value) => !value)}
          width={MOBILE.touch}
          height={MOBILE.touch}
          alignItems="center"
          justifyContent="center"
          testID={`${testID}-toggle`}
        >
          <MaterialIcons
            name={shown ? 'visibility-off' : 'visibility'}
            size={MOBILE.iconSm}
            color={theme.muted?.val}
          />
        </XStack>
      }
    />
  );
}
