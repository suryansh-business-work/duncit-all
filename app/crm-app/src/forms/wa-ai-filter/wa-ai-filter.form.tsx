import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaAiFilterSchema,
  waAiFilterDefaults,
  type WaAiFilterValues,
} from './wa-ai-filter.types';

interface Props {
  busy: boolean;
  onSubmit: (values: WaAiFilterValues) => void;
}

/** A sentence that says who to look for; AI turns it into rules. */
export function WaAiFilterForm({ busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaAiFilterValues>(makeWaAiFilterSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaAiFilterValues, any, WaAiFilterValues>({
    defaultValues: waAiFilterDefaults,
    resolver,
  });
  return (
    <YStack gap="$2">
      <TextField
        control={control}
        name="prompt"
        label={t('crmWaLeads.filter.askLabel')}
        placeholder={t('crmWaLeads.filter.askPlaceholder')}
        hint={t('crmWaLeads.filter.askHint')}
        testID="wa-ask-prompt"
      />
      <DuncitButton
        label={t('crmWaLeads.filter.ask')}
        onPress={handleSubmit(onSubmit)}
        variant="outline"
        size="sm"
        loading={busy}
        testID="wa-ask-submit"
      />
    </YStack>
  );
}
