import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildRequestSchema, type RequestFormProps, type RequestValues } from './request.types';

/** What a workflow should do, in words (RHF + Zod). */
export default function RequestForm({ formId, onSubmit }: Readonly<RequestFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildRequestSchema(t), [t]);
  const { control, handleSubmit } = useForm<RequestValues>({ defaultValues: { request: '' }, resolver: zodResolver(schema) });
  return (
    <Box component="form" id={formId} noValidate onSubmit={handleSubmit(onSubmit)} sx={{ pt: 1 }} data-testid="workflow-request-form">
      <RhfTextField control={control} name="request" label={t('workflows.create.aiRequest')} hint={t('workflows.create.aiHint')} multiline minRows={4} maxRows={14} />
    </Box>
  );
}
