import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { ManualTaskAction } from '../manual-tasks/manualTasks.queries';
import { ACTION_LABEL, manualTaskDefaults, manualTaskSchema, needsHighlight, type ManualTaskFormProps, type ManualTaskValues } from './manual-task.types';

/**
 * Social Accounts › Tasks › New task: which Instagram account, what to do by
 * hand in the app, the Highlight it is about, a link to the story or post and
 * the steps. Nothing is done on Instagram from here.
 */
export default function ManualTaskForm({ accounts, onSubmit, onCancel }: Readonly<ManualTaskFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => manualTaskSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ManualTaskValues, unknown, ManualTaskValues>({
    defaultValues: manualTaskDefaults(accounts),
    resolver: zodResolver(schema) as unknown as Resolver<ManualTaskValues, unknown, ManualTaskValues>,
  });
  const action = useWatch({ control, name: 'action' });
  const accountOptions = accounts.filter((account) => account.platform === 'INSTAGRAM').map((account) => ({ value: account.id, label: account.name }));
  const actionOptions = (Object.keys(ACTION_LABEL) as ManualTaskAction[]).map((value) => ({ value, label: t(ACTION_LABEL[value]) }));

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="manual-task-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <RhfSelect control={control} name="account_id" label={t('marketing.socialTasks.account')} options={accountOptions} required />
        <RhfSelect control={control} name="action" label={t('marketing.socialTasks.action')} options={actionOptions} required />
        {needsHighlight(action) && (
          <RhfTextField
            control={control}
            name="highlight"
            label={t('marketing.socialTasks.highlight')}
            hint={t('marketing.socialTasks.highlightHint')}
            required
            slotProps={{ htmlInput: { 'data-testid': 'manual-task-highlight' } }}
          />
        )}
        <RhfTextField
          control={control}
          name="permalink"
          label={t('marketing.socialTasks.permalink')}
          hint={t('marketing.socialTasks.permalinkHint')}
          slotProps={{ htmlInput: { 'data-testid': 'manual-task-permalink' } }}
        />
        <RhfTextField
          control={control}
          name="instructions"
          label={t('marketing.socialTasks.instructions')}
          hint={t('marketing.socialTasks.instructionsHint')}
          required={action === 'OTHER'}
          multiline
          minRows={3}
          slotProps={{ htmlInput: { 'data-testid': 'manual-task-instructions' } }}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={formState.isSubmitting} data-testid="manual-task-save">
            {t('marketing.socialTasks.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
