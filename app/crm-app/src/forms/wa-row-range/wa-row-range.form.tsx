import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import {
  makeWaRowRangeSchema,
  waRowRangeDefaults,
  type WaRowRangeValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  /** How many rows the view has. */
  total: number;
  onSubmit: (values: WaRowRangeValues) => void;
}

/** The first and last row of the rows to act on. */
export function WaRowRangeForm({ total, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<WaRowRangeValues>(makeWaRowRangeSchema(t, total)),
    [t, total],
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaRowRangeValues, any, WaRowRangeValues>({
    defaultValues: waRowRangeDefaults,
    resolver,
  });
  return (
    <YStack gap="$4">
      <XStack gap="$3">
        <YStack flex={1}>
          <TextField
            control={control}
            name="from"
            label={t('crmWaLeads.rows.from')}
            keyboardType="number-pad"
            testID="wa-row-from"
          />
        </YStack>
        <YStack flex={1}>
          <TextField
            control={control}
            name="to"
            label={t('crmWaLeads.rows.to')}
            keyboardType="number-pad"
            testID="wa-row-to"
          />
        </YStack>
      </XStack>
      <DuncitButton
        label={t('crmWaLeads.rows.apply')}
        onPress={handleSubmit(onSubmit)}
        testID="wa-row-apply"
      />
    </YStack>
  );
}
