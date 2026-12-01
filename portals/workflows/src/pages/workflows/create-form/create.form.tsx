import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildCreateSchema, type CreateFormProps, type CreateValues } from './create.types';

/** A new, empty workflow: what it is called (RHF + Zod). */
export default function CreateForm({ formId, onSubmit }: Readonly<CreateFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildCreateSchema(t), [t]);
  const { control, handleSubmit } = useForm<CreateValues>({ defaultValues: { name: '', description: '' }, resolver: zodResolver(schema) });
  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit(onSubmit)} spacing={1} sx={{ pt: 1 }} data-testid="workflow-create-form">
      <RhfTextField control={control} name="name" label={t('workflows.create.name')} hint={t('workflows.create.nameHint')} />
      <RhfTextField control={control} name="description" label={t('workflows.create.description')} multiline minRows={2} />
    </Stack>
  );
}
