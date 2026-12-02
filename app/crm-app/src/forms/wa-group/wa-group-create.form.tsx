import { useMemo } from 'react';
import { useForm, type Control } from 'react-hook-form';

import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaGroupCreateSchema,
  waGroupMessages,
  type WaGroupCreateValues,
} from './wa-group.types';

/** The new group's form, held by the screen: its Create button stays pinned under the thumb. */
export function useWaGroupCreateForm(onSubmit: (values: WaGroupCreateValues) => Promise<void>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<WaGroupCreateValues>(makeWaGroupCreateSchema(waGroupMessages(t))),
    [t],
  );
  const { control, handleSubmit } = useForm<WaGroupCreateValues>({
    defaultValues: { name: '', phones: '' },
    resolver,
  });
  return { control, submit: handleSubmit(onSubmit) };
}

/** A new group: its name and the first people in it, one number a line. */
export function WaGroupCreateForm({
  control,
}: Readonly<{ control: Control<WaGroupCreateValues> }>) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        control={control}
        name="name"
        label={t('marketing.waHub.groupName')}
        required
        testID="wa-group-create-name"
      />
      <TextField
        control={control}
        name="phones"
        label={t('marketing.waHub.phones')}
        hint={t('marketing.waHub.phonesHint')}
        multiline
        keyboardType="phone-pad"
        required
        testID="wa-group-create-phones"
      />
    </>
  );
}
