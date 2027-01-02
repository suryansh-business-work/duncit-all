import { Controller, useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { warehouseSchema, type WarehouseFormValues } from '@duncit/forms/schemas';

import { AppSwitch } from '@/components/AppSwitch';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  defaultValues: WarehouseFormValues;
  busy: boolean;
  /** The server's refusal of the last save (a nickname is unique per brand). */
  apiError: string | null;
  onSave: (values: WarehouseFormValues) => void;
  onCancel: () => void;
}

/**
 * Add or edit one pickup address with the shared ShipRocket rules: a nickname of
 * at most 36 characters, a ten-digit mobile, a ten-character street line and a
 * six-digit PIN. RN twin of the Partner app's WarehouseForm.
 */
export function WarehouseForm({
  defaultValues,
  busy,
  apiError,
  onSave,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<WarehouseFormValues, unknown, WarehouseFormValues>({
    defaultValues,
    resolver: formResolver<WarehouseFormValues>(warehouseSchema),
    mode: 'onBlur',
  });
  const primaryLabel = t('partners.ecommBrandPage.useAsTheDefaultWarehouseFor');

  return (
    <YStack gap={12} testID="warehouse-form">
      {apiError ? (
        <Text role="alert" fontSize={13} color="$danger" testID="warehouse-form-error">
          {apiError}
        </Text>
      ) : null}
      <FormTextField
        control={control}
        name="nickname"
        label={t('partners.ecommBrandPage.warehouseName')}
        hint={t('partners.warehouses.nicknameHint')}
        maxLength={36}
        required
      />
      <FormTextField
        control={control}
        name="contact_name"
        label={t('partners.ecommBrandPage.contactName')}
        required
      />
      <FormTextField
        control={control}
        name="phone"
        label={t('shell.common.phone')}
        hint={t('partners.warehouses.phoneHint')}
        keyboardType="phone-pad"
        required
      />
      <FormTextField
        control={control}
        name="email"
        label={t('shell.common.email')}
        keyboardType="email-address"
        autoCapitalize="none"
        required
      />
      <FormTextField
        control={control}
        name="address_line1"
        label={t('partners.common.addressLine1')}
        hint={t('partners.warehouses.addressHint')}
        required
      />
      <FormTextField
        control={control}
        name="address_line2"
        label={t('partners.common.addressLine2')}
      />
      <XStack gap={12} alignItems="flex-start" testID="warehouse-form-city-state">
        <YStack flex={1}>
          <FormTextField control={control} name="city" label={t('partners.common.city')} required />
        </YStack>
        <YStack flex={1}>
          <FormTextField
            control={control}
            name="state"
            label={t('partners.ecommBrandPage.state')}
            required
          />
        </YStack>
      </XStack>
      <XStack gap={12} alignItems="flex-start" testID="warehouse-form-pincode-country">
        <YStack flex={1}>
          <FormTextField
            control={control}
            name="pincode"
            label={t('partners.ecommBrandPage.pincode')}
            keyboardType="number-pad"
            maxLength={6}
            required
          />
        </YStack>
        <YStack flex={1}>
          <FormTextField
            control={control}
            name="country"
            label={t('partners.ecommBrandPage.country')}
            required
          />
        </YStack>
      </XStack>
      <Controller
        control={control}
        name="is_default"
        render={({ field }) => (
          <XStack alignItems="center" justifyContent="space-between" gap={12}>
            <Text flex={1} fontSize={14} color="$color">
              {primaryLabel}
            </Text>
            <AppSwitch
              value={field.value}
              onValueChange={field.onChange}
              accessibilityLabel={primaryLabel}
              testID="warehouse-form-default"
            />
          </XStack>
        )}
      />
      <XStack gap={12}>
        <YStack flex={1}>
          <DuncitButton
            label={t('shell.common.cancel')}
            variant="outline"
            fullWidth
            disabled={busy}
            testID="warehouse-form-cancel"
            onPress={onCancel}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            label={t('shell.common.save')}
            fullWidth
            loading={busy}
            testID="warehouse-form-save"
            onPress={handleSubmit(onSave)}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
