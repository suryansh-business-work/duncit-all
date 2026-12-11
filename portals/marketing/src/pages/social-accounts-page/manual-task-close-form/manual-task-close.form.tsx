import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ReplayIcon from '@mui/icons-material/Replay';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { ManualTaskStatus } from '../manual-tasks/manualTasks.queries';
import { manualTaskCloseSchema, type ManualTaskCloseFormProps, type ManualTaskCloseValues } from './manual-task-close.types';

/** Close an open task as done or skipped, with an optional note; reopen a closed one. */
export default function ManualTaskCloseForm({ status, onSubmit }: Readonly<ManualTaskCloseFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => manualTaskCloseSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ManualTaskCloseValues, unknown, ManualTaskCloseValues>({
    defaultValues: { note: '' },
    resolver: zodResolver(schema) as unknown as Resolver<ManualTaskCloseValues, unknown, ManualTaskCloseValues>,
  });
  const close = (next: ManualTaskStatus) => handleSubmit((values) => onSubmit(next, values.note));

  if (status !== 'OPEN') {
    return (
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton startIcon={<ReplayIcon />} loading={formState.isSubmitting} onClick={close('OPEN')} data-testid="manual-task-reopen">
          {t('marketing.socialTasks.reopen')}
        </DuncitButton>
      </Stack>
    );
  }
  return (
    <form noValidate onSubmit={close('DONE')} data-testid="manual-task-close-form">
      <Stack spacing={1.5}>
        <RhfTextField
          control={control}
          name="note"
          label={t('marketing.socialTasks.note')}
          hint={t('marketing.socialTasks.noteHint')}
          multiline
          minRows={2}
          slotProps={{ htmlInput: { 'data-testid': 'manual-task-note' } }}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton startIcon={<SkipNextIcon />} loading={formState.isSubmitting} onClick={close('SKIPPED')} data-testid="manual-task-skip">
            {t('marketing.socialTasks.skip')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<CheckIcon />} loading={formState.isSubmitting} data-testid="manual-task-done">
            {t('marketing.socialTasks.done')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
