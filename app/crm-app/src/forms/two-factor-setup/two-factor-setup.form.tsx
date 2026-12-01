import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import {
  makeTwoFactorCodeSchema,
  twoFactorCodeDefaults,
  type TwoFactorCodeValues,
} from './two-factor-setup.types';

const CODE_LENGTH = 6;
/** Room for a recovery code typed with its dash and spaces. */
const RECOVERY_MAX = 20;

interface Props {
  /** A recovery code works too: off while setting up, as only the app can prove the scan. */
  allowRecovery: boolean;
  submitLabel: string;
  /** Runs the step; a thrown error's message is shown under the form. */
  onSubmit: (code: string) => Promise<void>;
  /** Prefix for the field, button and error testIDs. */
  testID: string;
}

/** The one code box turning the authenticator app on or off asks through. */
export function TwoFactorCodeForm({
  allowRecovery,
  submitLabel,
  onSubmit,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const resolver = useMemo(
    () => formResolver<TwoFactorCodeValues>(makeTwoFactorCodeSchema(t, { allowRecovery })),
    [t, allowRecovery],
  );
  const { control, handleSubmit, formState } = useForm<
    TwoFactorCodeValues,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any,
    TwoFactorCodeValues
  >({ defaultValues: twoFactorCodeDefaults, resolver, mode: 'onTouched' });

  const submit = handleSubmit(async ({ code }) => {
    setError(null);
    try {
      await onSubmit(code);
    } catch (err) {
      setError(errorMessage(err, t('shell.profile.genericError')));
    }
  });

  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="code"
        label={
          allowRecovery ? t('shell.twoFactor.codeOrRecoveryLabel') : t('shell.twoFactor.codeLabel')
        }
        hint={
          allowRecovery ? t('shell.twoFactor.codeOrRecoveryHint') : t('shell.twoFactor.codeHint')
        }
        // A recovery code has letters, so the number pad is for the app's code alone.
        keyboardType={allowRecovery ? 'default' : 'number-pad'}
        autoComplete="one-time-code"
        maxLength={allowRecovery ? RECOVERY_MAX : CODE_LENGTH}
        testID={`${testID}-code`}
      />
      <DuncitButton
        label={submitLabel}
        onPress={submit}
        loading={formState.isSubmitting}
        fullWidth
        testID={`${testID}-submit`}
      />
      {error ? (
        <Text color="$danger" role="alert" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
