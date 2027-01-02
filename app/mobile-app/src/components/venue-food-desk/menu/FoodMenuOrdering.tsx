import { Controller, useFormState, useWatch, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { canTakeFoodOrders, type FoodMenuConfig, type FoodMenuFormValues } from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';
import { useBrandIntegrations } from '@/hooks/useBrandIntegrations';
import { FoodAccountPicker } from './FoodAccountPicker';
import { FoodMenuTaxFields } from './FoodMenuTaxFields';

interface Props {
  control: Control<FoodMenuFormValues>;
  config: FoodMenuConfig;
  /** The venue's saved GST number; '' when it has none. */
  savedGstin: string;
  /** Before approval a first GST number is given with the venue's documents, not here. */
  approved: boolean;
  /** Off where a section row above already names the block. */
  titled?: boolean;
}

/**
 * Online ordering & payments on the app: the owner's Razorpay account that
 * guests pay, picked or added here, the switch that opens ordering
 * from the venue's QR, the QR discount, the venue's GST and the invoice GST
 * number. The twin of @duncit/venue-food's ordering fields.
 */
export function FoodMenuOrdering({
  control,
  config,
  savedGstin,
  approved,
  titled = true,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const menu = useWatch({ control, name: 'food_menu' });
  const accountId = useWatch({ control, name: 'food_ordering.razorpay_integration_id' });
  const integrations = useBrandIntegrations();
  const { errors } = useFormState({ control, name: 'food_ordering.enabled' });
  const accountReady = integrations.connections.some(
    (connection) => connection.id === accountId && connection.status.connected,
  );
  const canEnable = canTakeFoodOrders(menu, accountReady);

  return (
    <YStack gap={12} testID="food-menu-ordering">
      {titled ? (
        <Text role="heading" fontSize={15} fontWeight="700" color="$color">
          {t('venueFoodOwner.menu.orderingTitle')}
        </Text>
      ) : null}
      <FoodAccountPicker control={control} integrations={integrations} />
      <Controller
        control={control}
        name="food_ordering.enabled"
        render={({ field }) => (
          <ToggleRow
            testID="food-menu-ordering-enabled"
            label={t('venueFoodOwner.menu.orderingEnabled')}
            hint={
              errors.food_ordering?.enabled?.message ??
              (canEnable
                ? t('venueFoodOwner.menu.orderingEnabledHint')
                : t('venueFoodOwner.menu.orderingLockedHint'))
            }
            value={field.value}
            disabled={!canEnable && !field.value}
            onChange={field.onChange}
          />
        )}
      />
      <FormTextField
        control={control}
        name="food_ordering.discount_pct"
        label={t('venueFoodOwner.menu.discount')}
        hint={t('venueFoodOwner.menu.discountHint', {
          vars: { max: config.food_discount_max_pct },
        })}
        keyboardType="number-pad"
        digitsOnly
      />
      <Text role="heading" fontSize={15} fontWeight="700" color="$color">
        {t('venueFoodOwner.menu.taxTitle')}
      </Text>
      <FoodMenuTaxFields control={control} />
      {/* An owner gives the number once; a saved one is shown locked (the server refuses a change). */}
      {approved || savedGstin ? (
        <FormTextField
          control={control}
          name="gstin"
          label={t('shell.foodTax.gstin')}
          hint={savedGstin ? t('shell.foodTax.gstinLocked') : t('shell.foodTax.gstinHint')}
          autoCapitalize="characters"
          maxLength={15}
          editable={!savedGstin}
        />
      ) : (
        <Text fontSize={12} color="$muted" testID="food-menu-gstin-documents">
          {t('partners.registerVenuePage.foodGstinInDocuments')}
        </Text>
      )}
    </YStack>
  );
}
