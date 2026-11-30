import { useMemo } from 'react';
import { useForm, type Control } from 'react-hook-form';

import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaResolveLogSchema,
  waResolveLogDefaults,
  type WaResolveLogValues,
} from './wa-resolve-log.types';

/** The note's form, held by the dialog: its Save is the dialog's own button. */
export function useWaResolveLogForm(onSubmit: (values: WaResolveLogValues) => Promise<void>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaResolveLogValues>(makeWaResolveLogSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, reset } = useForm<WaResolveLogValues, any, WaResolveLogValues>({
    defaultValues: waResolveLogDefaults,
    resolver,
  });
  return { control, submit: handleSubmit(onSubmit), reset };
}

/** What was done about the log, for the next person. */
export function WaResolveLogForm({ control }: Readonly<{ control: Control<WaResolveLogValues> }>) {
  const { t } = useTranslation();
  return (
    <TextField
      control={control}
      name="note"
      label={t('crmWaGen.logs.resolveNote')}
      hint={t('crmWaGen.logs.resolveNoteHint')}
      multiline
      testID="wa-resolve-note"
    />
  );
}
