import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { razorpayConnectionsOf, type FoodMenuFormValues } from '@duncit/utils';

import { ConnectionSheet } from '@/components/brand-integrations/ConnectionSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { SelectSheet } from '@/forms/components/SelectSheet';
import type { PartnerIntegration, useBrandIntegrations } from '@/hooks/useBrandIntegrations';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<FoodMenuFormValues>;
  integrations: ReturnType<typeof useBrandIntegrations>;
}

/**
 * Which of the owner's saved Razorpay accounts the venue's food orders are paid
 * into, and a way to add one without leaving the form. Only an account that
 * passed its connection check can be picked; one that did not stays listed with
 * the reason. RN twin of @duncit/venue-food's FoodAccountPicker.
 */
export function FoodAccountPicker({ control, integrations }: Readonly<Props>) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const { field, fieldState } = useController({
    control,
    name: 'food_ordering.razorpay_integration_id',
  });
  const accounts = razorpayConnectionsOf(integrations.connections);
  const picked = accounts.find((account) => account.id === field.value);
  const noAccount = t('venueFoodOwner.menu.noAccount');
  const stateOf = ({ status }: (typeof accounts)[number]) => {
    if (!status.connected) return status.message || t('venueFoodOwner.menu.notConnected');
    return status.live_mode ? t('venueFoodOwner.menu.liveMode') : t('venueFoodOwner.menu.testMode');
  };
  // An account that failed its check cannot take orders: it is left for the owner to fix.
  const pickSaved = (saved: PartnerIntegration) => {
    if (saved.status.connected) field.onChange(saved.id);
  };

  return (
    <YStack gap={8} testID="food-menu-account">
      <SelectSheet
        testID="food-menu-razorpay"
        label={t('venueFoodOwner.menu.account')}
        value={picked?.id ?? ''}
        display={picked?.label ?? ''}
        placeholder={noAccount}
        options={[
          { value: '', label: noAccount },
          ...accounts.map((account) => ({
            value: account.id,
            label: account.label,
            hint: stateOf(account),
            disabled: !account.status.connected,
          })),
        ]}
        disabled={integrations.isLoading}
        error={fieldState.error?.message}
        onPick={field.onChange}
      />
      <Text fontSize={12} color="$muted">
        {t('venueFoodOwner.menu.accountHint')}
      </Text>
      {integrations.error ? (
        <Text role="alert" testID="food-menu-account-error" fontSize={12} color="$danger">
          {integrations.error}
        </Text>
      ) : null}
      <DuncitButton
        testID="food-menu-account-add"
        label={t('venueFoodOwner.menu.addAccount')}
        variant="outline"
        size="sm"
        onPress={() => setAdding(true)}
      />
      {adding ? (
        <ConnectionSheet
          provider="RAZORPAY"
          connection={null}
          saving={integrations.saving}
          onSave={(values) => integrations.save('RAZORPAY', null, values, pickSaved)}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </YStack>
  );
}
