import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { ENGAGEMENT_CALL_OUTCOMES, makeEngagementCallLogSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { OUTCOME_LABEL } from '../../lib/labels';
import type { CallLogFormProps, EngagementCallLogOutput, EngagementCallLogValues } from './call-log.types';

const EMPTY: EngagementCallLogValues = { outcome: '', minutes: '0', notes: '' };

/** How a call with a partner went, how long it took and what was said. */
export default function CallLogForm({ onSubmit, onCancel }: Readonly<CallLogFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeEngagementCallLogSchema(t), [t]);
  const options = useMemo(() => ENGAGEMENT_CALL_OUTCOMES.map((value) => ({ value, label: t(OUTCOME_LABEL[value]) })), [t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<EngagementCallLogValues, unknown, EngagementCallLogOutput>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  return (
    <Stack spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="call-log-form">
      <RhfSelect
        control={control}
        name="outcome"
        label={t('engagement.call.outcome')}
        options={options}
        required
        slotProps={{ htmlInput: { 'data-testid': 'call-log-outcome' } }}
      />
      <RhfTextField
        control={control}
        name="minutes"
        label={t('engagement.call.minutes')}
        hint={t('engagement.call.minutesHint')}
        required
        slotProps={{ htmlInput: { inputMode: 'numeric', 'data-testid': 'call-log-minutes' } }}
      />
      <RhfTextField
        control={control}
        name="notes"
        label={t('engagement.call.notes')}
        hint={t('engagement.call.notesHint')}
        multiline
        minRows={3}
        slotProps={{ htmlInput: { 'data-testid': 'call-log-notes' } }}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting} data-testid="call-log-cancel">
          {t('engagement.call.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={isSubmitting} data-testid="call-log-save">
          {t('engagement.call.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
