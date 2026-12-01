import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { PasswordField } from './PasswordField';
import {
  currentPasswordDefaults,
  makeCurrentPasswordSchema,
  makeNewPasswordSchema,
  newPasswordDefaults,
  type CurrentPasswordValues,
  type NewPasswordValues,
  type PasswordStepProps,
} from './change-password.types';

/** Step one: prove the current password; a code is emailed when it is right. */
export function CurrentPasswordForm({
  onSubmit,
  error,
}: Readonly<PasswordStepProps<CurrentPasswordValues>>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<CurrentPasswordValues>(makeCurrentPasswordSchema(t)),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<
    CurrentPasswordValues,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any,
    CurrentPasswordValues
  >({ defaultValues: currentPasswordDefaults, resolver, mode: 'onTouched' });
  return (
    <YStack gap="$3">
      <PasswordField
        control={control}
        name="current_password"
        label={t('shell.profile.security.currentPassword')}
        testID="change-password-current"
      />
      <DuncitButton
        label={t('shell.profile.security.sendCode')}
        onPress={handleSubmit(onSubmit)}
        loading={formState.isSubmitting}
        fullWidth
        testID="current-password-submit"
      />
      {error ? (
        <Text color="$danger" role="alert" testID="current-password-error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}

/** Step two: the emailed code and the new password, typed twice. */
export function NewPasswordForm({
  onSubmit,
  error,
}: Readonly<PasswordStepProps<NewPasswordValues>>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<NewPasswordValues>(makeNewPasswordSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, formState } = useForm<NewPasswordValues, any, NewPasswordValues>({
    defaultValues: newPasswordDefaults,
    resolver,
    mode: 'onTouched',
  });
  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="otp"
        label={t('shell.profile.security.otp')}
        variant="pill"
        icon="pin"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        maxLength={6}
        testID="change-password-otp"
      />
      <PasswordField
        control={control}
        name="new_password"
        label={t('shell.profile.security.newPassword')}
        hint={t('shell.profile.security.newPasswordHint')}
        testID="change-password-new"
      />
      <PasswordField
        control={control}
        name="confirm_password"
        label={t('shell.profile.security.confirmPassword')}
        testID="change-password-confirm"
      />
      <DuncitButton
        label={t('shell.profile.security.updatePassword')}
        onPress={handleSubmit(onSubmit)}
        loading={formState.isSubmitting}
        fullWidth
        testID="new-password-submit"
      />
      {error ? (
        <Text color="$danger" role="alert" testID="new-password-error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
