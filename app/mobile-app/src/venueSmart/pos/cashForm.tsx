import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, YStack } from 'tamagui';
import { z } from 'zod';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

import { requiredRupees } from './amountRules';
import { cashSuggestions, changeFor } from './cashMath';
import { ChoiceChips } from './ChoiceChips';
import { money, paiseToRupeesText } from './money';
import { MoneyRow } from './PosBits';

export interface CashValues {
  tendered: string;
}

/** The cash taken for `amount` paise: what was handed over (at least the amount) and the change it leaves. */
export function useCashForm(amount: number) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      z
        .object({ tendered: requiredRupees(t) })
        .refine((values) => changeFor(amount, values.tendered) !== null, {
          path: ['tendered'],
          error: t('venueSmartPos.cash.short', { vars: { amount: money(amount) } }),
        }),
    [t, amount],
  );
  const form = useForm<CashValues>({
    resolver: zodResolver(schema),
    defaultValues: { tendered: paiseToRupeesText(amount) },
  });
  const tendered = useWatch({ control: form.control, name: 'tendered' });
  return { form, tendered, change: changeFor(amount, tendered) };
}

export type CashForm = ReturnType<typeof useCashForm>;

/** What is due, the usual notes to tap, what was handed over and the change to give back. */
export function CashFields({ amount, cash }: Readonly<{ amount: number; cash: CashForm }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={14}>
      <MoneyRow label={t('venueSmartPos.cash.due')} value={money(amount)} strong />
      {amount > 0 ? (
        <>
          <ChoiceChips
            testID="pos-cash-quick"
            label={t('venueSmartPos.cash.quick')}
            choices={cashSuggestions(amount).map((paise) => ({
              value: paiseToRupeesText(paise),
              label: money(paise),
            }))}
            picked={[cash.tendered]}
            onPick={(value) => cash.form.setValue('tendered', value, { shouldValidate: true })}
          />
          <FormTextField
            control={cash.form.control}
            name="tendered"
            label={t('venueSmartPos.cash.received')}
            keyboardType="number-pad"
            digitsOnly
            required
          />
          {cash.change === null ? null : (
            <MoneyRow
              testID="pos-cash-preview"
              label={t('venueSmartPos.cash.giveBack')}
              value={money(cash.change)}
              tone="good"
              strong
            />
          )}
        </>
      ) : (
        <Text fontSize={15} color="$muted">
          {t('venueSmartPos.cash.nothing')}
        </Text>
      )}
    </YStack>
  );
}

/** The change to hand back, big. */
export function ChangeToGive({ change }: Readonly<{ change: number }>) {
  const { t } = useTranslation();
  return (
    <YStack alignItems="center" gap={4}>
      <Text fontSize={16} color="$muted">
        {t('venueSmartPos.cash.giveBack')}
      </Text>
      <Text testID="pos-cash-change" fontSize={40} fontWeight="800" color="$success">
        {money(change)}
      </Text>
    </YStack>
  );
}
