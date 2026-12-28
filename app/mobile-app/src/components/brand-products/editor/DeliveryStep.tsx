import { useWatch } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import { pickupUnusableReason } from '@duncit/forms/schemas';

import { WizardNote } from '@/components/brand-wizard/WizardNote';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { SelectSheet } from '@/forms/components/SelectSheet';
import type { useBrandPickups } from '@/hooks/useBrandPickups';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListingFormApi } from './useListingForm';

interface Props {
  form: ListingFormApi;
  desk: ReturnType<typeof useBrandPickups>;
  /** The page a pickup address is added and followed on. */
  onOpenPickups: () => void;
}

/**
 * How the product reaches the shopper: ShipRocket, from one of the brand's
 * approved pickup addresses, with an optional free-delivery offer.
 */
export function DeliveryStep({ form, desk, onOpenPickups }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, setValue, formState } = form;
  const [target, pickupId] = useWatch({ control, name: ['delivery_target', 'pickup_location_id'] });
  const pickups = desk.pickups ?? [];
  const picked = pickups.find(({ id }) => id === pickupId);
  const usable = pickups.some((pickup) => !pickupUnusableReason(t, pickup));
  const missing = pickups.length === 0 ? 'noPickupAddress' : 'noApprovedPickup';
  const label = t('partners.listProductsPage.shipFromWarehouse');
  return (
    <>
      <ChipSelectField
        label={t('partners.listProductsPage.deliveryOption')}
        options={[
          { value: 'SHIPROCKET', label: t('partners.listProductsPage.shiprocketDelivery') },
        ]}
        value={target}
        onChange={(next) =>
          setValue('delivery_target', next, { shouldDirty: true, shouldValidate: true })
        }
        error={formState.errors.delivery_target?.message}
        testID="listing-delivery"
      />
      {desk.error ? (
        <LoadErrorNotice
          testID="listing-pickups-error"
          message={desk.error}
          onRetry={desk.reload}
        />
      ) : null}
      {desk.pickups && !usable ? (
        <WizardNote
          tone="warning"
          text={t(
            missing === 'noPickupAddress'
              ? 'partners.listProductsPage.noPickupAddress'
              : 'partners.listProductsPage.noApprovedPickup',
          )}
          testID="listing-pickup-warning"
        >
          <XStack>
            <DuncitButton
              label={t('partners.listProductsPage.openBrandSettings')}
              variant="outline"
              size="sm"
              testID="listing-open-pickups"
              onPress={onOpenPickups}
            />
          </XStack>
        </WizardNote>
      ) : null}
      <YStack>
        <SelectSheet
          label={label}
          placeholder={label}
          value={pickupId}
          display={picked ? `${picked.nickname} — ${picked.city}` : ''}
          options={pickups.map((pickup) => {
            const reason = pickupUnusableReason(t, pickup);
            return {
              value: pickup.id,
              label: `${pickup.nickname} — ${pickup.city}`,
              hint: reason ?? undefined,
              disabled: reason !== null,
            };
          })}
          error={formState.errors.pickup_location_id?.message}
          onPick={(id) =>
            setValue('pickup_location_id', id, { shouldDirty: true, shouldValidate: true })
          }
          testID="listing-pickup"
        />
      </YStack>
      <WizardNote
        tone="info"
        text={t('partners.listProductsPage.pickupHint')}
        testID="listing-pickup-hint"
      />
      <FormTextField
        control={control}
        name="free_delivery_above"
        label={t('partners.listProductsPage.freeDeliveryAbove')}
        hint={t('partners.listProductsPage.freeDeliveryHint')}
        keyboardType="number-pad"
        digitsOnly
      />
      <WizardNote
        tone="info"
        text={t('partners.listProductsPage.shiprocketNote')}
        testID="listing-shiprocket-note"
      />
    </>
  );
}
