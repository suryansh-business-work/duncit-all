import { formResolver } from '../../utils/form-resolver';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import {
  addressValuesFrom,
  buildAddressInput,
  isVerificationLocked,
  makeAddressSchema,
  type AddressValues,
} from '@duncit/verification';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { FormTextField } from '@/components/FormTextField';
import type { AddressInput, Verification } from '@/hooks/useVerifications';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { CardAction, VerificationCard } from './VerificationCard';

interface Props {
  item: Verification;
  busy: boolean;
  onSubmit: (values: AddressInput) => void;
}

/** Address verification — structured manual form (State / City / Pincode / line)
 * instead of a document upload. Approved and under-review rows are read-only.
 * The submit is the full-width filled pill mWeb's MUI card draws (rule 27).
 *
 * The schema, the prefill and the input builder come from @duncit/verification,
 * so this form and mWeb's MUI card accept exactly the same addresses. */
export function AddressCard({ item, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const schema = useMemo(() => makeAddressSchema(t), [t]);
  const { control, handleSubmit } = useForm<AddressValues, any, AddressValues>({
    resolver: formResolver<AddressValues>(schema),
    defaultValues: addressValuesFrom(item),
  });
  const locked = isVerificationLocked(item.status);

  const submit = handleSubmit((values) => onSubmit(buildAddressInput(values)));
  const submitLabel =
    item.status === 'NOT_SUBMITTED'
      ? t('verification.submitAddress')
      : t('verification.updateAddress');

  return (
    <VerificationCard item={item}>
      {locked ? null : (
        <YStack gap={12}>
          <FormTextField
            control={control}
            name="state"
            label={t('verification.state')}
            placeholder={t('verification.statePlaceholder')}
            required
          />
          <FormTextField
            control={control}
            name="city"
            label={t('verification.city')}
            placeholder={t('verification.cityPlaceholder')}
            required
          />
          <FormTextField
            control={control}
            name="pincode"
            label={t('verification.pincode')}
            placeholder={t('verification.pincodePlaceholder')}
            keyboardType="number-pad"
            required
          />
          <FormTextField
            control={control}
            name="line1"
            label={t('verification.line1')}
            placeholder={t('verification.line1Placeholder')}
            required
          />
          <FormTextField
            control={control}
            name="line2"
            label={t('verification.line2')}
            placeholder={t('verification.line2Placeholder')}
          />
          <FormTextField
            control={control}
            name="country"
            label={t('verification.country')}
            placeholder={t('verification.countryPlaceholder')}
          />
          <CardAction testID="verification-address-bar">
            <XStack
              testID="verification-submit-address"
              tabIndex={0}
              role="button"
              aria-label={t('verification.submitAddress')}
              aria-disabled={busy}
              onPress={busy ? undefined : submit}
              alignSelf="stretch"
              alignItems="center"
              justifyContent="center"
              gap={8}
              height={44}
              paddingHorizontal={spacing.lg}
              borderRadius={999}
              borderWidth={1}
              borderColor="$primary"
              backgroundColor="$primary"
              opacity={busy ? 0.6 : 1}
              pressStyle={PRESS_STYLE.control}
            >
              {busy ? <Spinner testID="address-busy" size="small" color={onPrimary} /> : null}
              <Text fontSize={14} fontWeight="600" color="$onPrimary">
                {submitLabel}
              </Text>
            </XStack>
          </CardAction>
        </YStack>
      )}
    </VerificationCard>
  );
}
