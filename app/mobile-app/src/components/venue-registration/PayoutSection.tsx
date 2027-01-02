import { Controller, useWatch, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { BANK_PAYOUT_METHODS, type RegisterVenueValues } from '@duncit/forms/schemas';

import { FieldLabel } from '@/components/Field';
import { FormTextField } from '@/components/FormTextField';
import { SelectChip } from '@/components/venue-availability/SelectChip';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<RegisterVenueValues>;
  /** Payout details cannot be changed here once the venue is approved. */
  locked: boolean;
}

const upperCase = (text: string) => text.toUpperCase();

/** How the venue is paid: UPI, or a bank account. Web twin: PayoutMethodSection. */
export function PayoutSection({ control, locked }: Readonly<Props>) {
  const { t } = useTranslation();
  const method = useWatch({ control, name: 'payout_method' });
  const label = t('partners.registerVenuePage.payoutMethod');
  const text = { control, editable: !locked, required: true } as const;
  return (
    <YStack gap={spacing.fieldField}>
      {locked ? (
        <Text role="status" testID="venue-payout-locked" fontSize={13} color="$muted">
          {t('partners.registerVenuePage.payoutLockedAfterApproval')}
        </Text>
      ) : null}
      <Controller
        control={control}
        name="payout_method"
        render={({ field, fieldState }) => (
          <YStack gap={spacing.labelField}>
            <FieldLabel label={label} required testID="venue-payout-method" />
            <Text fontSize={12} color="$muted">
              {t('partners.registerVenuePage.payoutMethodHint')}
            </Text>
            <XStack gap={8} flexWrap="wrap" role="radiogroup" aria-label={label}>
              {(locked ? [field.value].filter(Boolean) : BANK_PAYOUT_METHODS).map((option) => (
                <SelectChip
                  key={option}
                  testID={`venue-payout-${option}`}
                  role="radio"
                  label={option}
                  selected={field.value === option}
                  onPress={() => field.onChange(option)}
                />
              ))}
            </XStack>
            <FieldError message={fieldState.error?.message} testID="venue-payout-method-error" />
          </YStack>
        )}
      />
      <FormTextField
        {...text}
        name="account_holder_name"
        label={t('partners.registerVenuePage.accountHolderName')}
        hint={t('partners.registerVenuePage.hints.accountHolder')}
      />
      {method === 'UPI' ? (
        <FormTextField
          {...text}
          name="upi_id"
          label={t('partners.registerVenuePage.upiId')}
          hint={t('partners.registerVenuePage.hints.upiId')}
          autoCapitalize="none"
        />
      ) : null}
      {method && method !== 'UPI' ? (
        <>
          <FormTextField
            {...text}
            name="account_number"
            label={t('partners.registerVenuePage.accountNumber')}
            hint={t('partners.registerVenuePage.hints.accountNumber')}
            keyboardType="number-pad"
          />
          <FormTextField
            {...text}
            name="ifsc_code"
            label={t('partners.registerVenuePage.ifscCode')}
            hint={t('partners.registerVenuePage.hints.ifsc')}
            autoCapitalize="characters"
            format={upperCase}
          />
        </>
      ) : null}
    </YStack>
  );
}
