import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import {
  BANK_METHOD_LABEL_KEYS,
  BANK_METHODS,
  buildBankInput,
  makeBankSchema,
  submissionErrorMessage,
  type BankInput,
  type BankValues,
} from '@duncit/verification';
import { Text, XStack, YStack } from 'tamagui';

import { radii, spacing } from '@duncit/auth-tokens';
import { FormTextField } from '@/components/FormTextField';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '../../utils/form-resolver';

import { KycPill } from './KycPill';
import { CardAction } from './VerificationCard';

interface Props {
  defaultValues: BankValues;
  busy: boolean;
  /** The daily ₹1-check cap is used up: the form says why and cannot send. */
  exhausted: boolean;
  /** Starts the check; throws with the reason when it fails. */
  onSubmit: (input: BankInput) => Promise<void>;
  /** Shown when the form replaces an approved account, to keep the old one. */
  onCancel?: () => void;
}

/** The bank account / UPI form that starts Razorpay's ₹1 check — mWeb's rules, Tamagui UI. */
export function BankAccountForm({
  defaultValues,
  busy,
  exhausted,
  onSubmit,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const schema = useMemo(() => makeBankSchema(t), [t]);
  const { control, handleSubmit } = useForm<BankValues, any, BankValues>({
    resolver: formResolver<BankValues>(schema),
    defaultValues,
  });
  const method = useWatch({ control, name: 'payout_method' });
  const [error, setError] = useState<string | null>(null);

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await onSubmit(buildBankInput(values));
    } catch (e) {
      setError(submissionErrorMessage(e, t('verification.bankFailed')));
    }
  });

  return (
    <YStack gap={12}>
      <Text fontSize={13} fontWeight="600" color="$color">
        {t('verification.payoutMethod')}
      </Text>
      <Controller
        control={control}
        name="payout_method"
        render={({ field }) => (
          <XStack
            role="radiogroup"
            aria-label={t('verification.payoutMethod')}
            gap={8}
            flexWrap="wrap"
          >
            {BANK_METHODS.map((value) => (
              <KycPill
                key={value}
                radio
                testID={`verification-bank-method-${value}`}
                label={t(BANK_METHOD_LABEL_KEYS[value])}
                selected={field.value === value}
                onPress={() => field.onChange(value)}
              />
            ))}
          </XStack>
        )}
      />
      <FormTextField
        control={control}
        name="account_holder_name"
        label={t('verification.holderName')}
        placeholder={t('verification.holderPlaceholder')}
        autoComplete="name"
        required
      />
      {method === 'UPI' ? (
        <FormTextField
          control={control}
          name="upi_id"
          label={t('verification.upiId')}
          placeholder={t('verification.upiPlaceholder')}
          autoCapitalize="none"
          required
        />
      ) : (
        <>
          <FormTextField
            control={control}
            name="account_number"
            label={t('verification.accountNumber')}
            placeholder={t('verification.accountNumberPlaceholder')}
            keyboardType="number-pad"
            digitsOnly
            required
          />
          <FormTextField
            control={control}
            name="ifsc_code"
            label={t('verification.ifscCode')}
            placeholder={t('verification.ifscPlaceholder')}
            autoCapitalize="characters"
            required
          />
        </>
      )}
      <XStack
        testID="verification-bank-info"
        gap={spacing.sm}
        padding={spacing.md}
        borderRadius={radii.lg}
        backgroundColor="$soft"
      >
        <MaterialIcons name="info-outline" size={18} color={primary} />
        <Text flex={1} fontSize={12} color="$muted">
          {t('verification.bankNote')}
        </Text>
      </XStack>
      <CardAction testID="verification-bank-bar">
        {exhausted ? (
          <Text role="alert" testID="verification-bank-exhausted" fontSize={12} color="$danger">
            {t('verification.bankNoAttempts')}
          </Text>
        ) : null}
        {error ? (
          <Text role="alert" testID="verification-bank-error" fontSize={12} color="$danger">
            {error}
          </Text>
        ) : null}
        <XStack gap={spacing.sm} flexWrap="wrap">
          <KycPill
            testID="verification-bank-submit"
            cta
            label={busy ? t('verification.verifyingBank') : t('verification.verifyBank')}
            busy={busy}
            disabled={exhausted}
            onPress={submit}
          />
          {onCancel ? (
            <KycPill
              testID="verification-bank-cancel"
              label={t('verification.cancel')}
              disabled={busy}
              onPress={onCancel}
            />
          ) : null}
        </XStack>
      </CardAction>
    </YStack>
  );
}
