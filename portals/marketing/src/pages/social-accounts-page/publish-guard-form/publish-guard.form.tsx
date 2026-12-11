import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { guardFormValues, publishGuardSchema, type PublishGuardFormProps, type PublishGuardFormValues } from './publish-guard.types';

const FIELDS = [
  ['daily_limit', 'dailyLimit'],
  ['min_interval_minutes', 'minInterval'],
  ['duplicate_window_days', 'duplicateWindow'],
  ['caption_similarity', 'captionSimilarity'],
] as const;

/** The limits every post must keep before it may be scheduled or sent; read-only for anyone who may not change them. */
export default function PublishGuardForm({ guard, canEdit, onSubmit }: Readonly<PublishGuardFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => publishGuardSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<PublishGuardFormValues, unknown, PublishGuardFormValues>({
    defaultValues: guardFormValues(guard),
    resolver: zodResolver(schema) as unknown as Resolver<PublishGuardFormValues, unknown, PublishGuardFormValues>,
    mode: 'onChange',
  });
  const disabled = !canEdit || formState.isSubmitting;

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="publish-guard-form">
      <Stack spacing={2}>
        {!canEdit && (
          <Alert severity="info" data-testid="publish-guard-read-only">
            {t('marketing.socialGuard.readOnly')}
          </Alert>
        )}
        {FIELDS.map(([name, key]) => (
          <RhfTextField
            key={name}
            control={control}
            name={name}
            label={t(`marketing.socialGuard.${key}`)}
            hint={t(`marketing.socialGuard.${key}Hint`)}
            type="number"
            required
            disabled={disabled}
            slotProps={{ htmlInput: { 'data-testid': `publish-guard-${name}` } }}
          />
        ))}
        {canEdit && (
          <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={formState.isSubmitting} data-testid="publish-guard-save">
              {t('marketing.socialGuard.save')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
