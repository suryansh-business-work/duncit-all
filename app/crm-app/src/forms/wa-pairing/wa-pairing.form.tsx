import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaPairingSchema,
  waPairingDefaults,
  type WaPairingFormProps,
  type WaPairingValues,
} from './wa-pairing.types';

/** The number of the phone to link, for a code to type on it instead of scanning the QR. */
export function WaPairingForm({
  submitting,
  error,
  hasCode,
  onSubmit,
}: Readonly<WaPairingFormProps>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaPairingValues>(makeWaPairingSchema(t)), [t]);
  const { control, handleSubmit } = useForm({ defaultValues: waPairingDefaults, resolver });

  return (
    <YStack gap="$3" testID="wa-pairing-form">
      {error ? <AuthAlert message={error} testID="wa-pairing-error" /> : null}
      <TextField
        control={control}
        name="phone"
        label={t('crmWaGen.accounts.phone')}
        hint={t('crmWaGen.accounts.phoneHint')}
        keyboardType="phone-pad"
        testID="wa-pairing-phone"
      />
      <DuncitButton
        label={hasCode ? t('crmWaGen.accounts.newCode') : t('crmWaGen.accounts.getCode')}
        onPress={handleSubmit(onSubmit)}
        variant="outline"
        loading={submitting}
        fullWidth
        testID="wa-pairing-submit"
      />
    </YStack>
  );
}
