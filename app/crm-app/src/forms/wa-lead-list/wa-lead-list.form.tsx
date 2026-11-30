import { useMemo } from 'react';
import { useForm, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';

import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { makeWaLeadListSchema, type WaLeadListValues } from './wa-lead-list.types';

/** The list's form, held by the dialog: its Save is the dialog's own button. */
export function useWaLeadListForm(
  defaultValues: WaLeadListValues,
  onSubmit: (values: WaLeadListValues) => Promise<void>,
) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaLeadListValues>(makeWaLeadListSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaLeadListValues, any, WaLeadListValues>({
    defaultValues,
    resolver,
  });
  return { control, submit: handleSubmit(onSubmit) };
}

/** The list's name and what it is for. */
export function WaLeadListForm({ control }: Readonly<{ control: Control<WaLeadListValues> }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="name"
        label={t('crmWaLeads.lists.name')}
        testID="wa-list-name"
      />
      <TextField
        control={control}
        name="description"
        label={t('shell.common.description')}
        hint={t('crmWaLeads.lists.descriptionHint')}
        testID="wa-list-description"
      />
    </YStack>
  );
}
