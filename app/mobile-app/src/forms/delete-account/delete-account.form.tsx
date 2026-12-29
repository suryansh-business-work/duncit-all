import { formResolver } from '../../utils/form-resolver';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTranslation } from '@/hooks/useTranslation';
import {
  deleteAccountDefaults,
  makeDeleteAccountSchema,
  type DeleteAccountValues,
} from './delete-account.types';

export interface DeleteAccountFormProps {
  loading?: boolean;
  errorMessage?: string | null;
  /** The account has no address: the code went to WhatsApp. */
  byWhatsapp?: boolean;
  onSubmit: (values: DeleteAccountValues) => void | Promise<void>;
}

/** Confirms the sent code and sends the deletion request — RN twin of
 * mWeb's form, same rules and same copy. */
export function DeleteAccountForm({
  loading,
  errorMessage,
  byWhatsapp = false,
  onSubmit,
}: Readonly<DeleteAccountFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeDeleteAccountSchema(t), [t]);
  const { control, handleSubmit } = useForm<DeleteAccountValues, any, DeleteAccountValues>({
    defaultValues: deleteAccountDefaults,
    resolver: formResolver<DeleteAccountValues>(schema),
    mode: 'onBlur',
  });

  return (
    <YStack gap={16}>
      <FormTextField
        control={control}
        name="otp"
        label={t('mweb.account.deletion.otpLabel')}
        placeholder={t('mweb.account.deletion.otpPlaceholder')}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        digitsOnly
        maxLength={6}
        required
        hint={t(
          byWhatsapp ? 'mweb.account.deletion.otpHintWhatsapp' : 'mweb.account.deletion.otpHint',
        )}
      />
      <FormTextField
        control={control}
        name="reason"
        label={t('mweb.account.deletion.reasonLabel')}
        placeholder={t('mweb.account.deletion.reasonPlaceholder')}
        hint={t('mweb.account.deletion.reasonHint')}
        multiline
        numberOfLines={3}
      />
      {errorMessage ? (
        <Text fontSize={14} color="$danger" testID="delete-account-error" role="alert">
          {errorMessage}
        </Text>
      ) : null}
      <PrimaryButton
        testID="delete-account-submit"
        label={loading ? t('mweb.account.deletion.submitting') : t('mweb.account.deletion.submit')}
        loading={loading}
        onPress={handleSubmit(onSubmit)}
      />
    </YStack>
  );
}
