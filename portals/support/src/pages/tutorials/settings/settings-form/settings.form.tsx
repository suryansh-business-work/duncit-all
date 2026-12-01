import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import ActionFields from './ActionFields';
import RuleFields from './RuleFields';
import StorageFields from './StorageFields';
import { tutorialSettingsSchema, type TutorialSettingsOutput, type TutorialSettingsValues } from './settings.types';

interface Props {
  initialValues: TutorialSettingsValues;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: TutorialSettingsOutput) => void;
}

/** Storage, validations and member actions, saved together. */
export default function TutorialSettingsForm({ initialValues, submitting, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => tutorialSettingsSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<TutorialSettingsValues, unknown, TutorialSettingsOutput>({
    values: initialValues,
    resolver: zodResolver(schema) as Resolver<TutorialSettingsValues, unknown, TutorialSettingsOutput>,
    mode: 'onTouched',
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="tutorial-settings-form">
      <Stack spacing={2}>
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={2}>
              <StorageFields control={control} />
              <RuleFields control={control} />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <ActionFields control={control} />
          </Grid>
        </Grid>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={() => reset()} disabled={!formState.isDirty || submitting} data-testid="tutorial-settings-reset">
            {t('support.tutorials.formReset')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={submitting} disabled={!formState.isDirty} data-testid="tutorial-settings-save">
            {t('shell.common.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
