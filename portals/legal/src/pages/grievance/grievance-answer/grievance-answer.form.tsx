import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { makeComplaintAnswerSchema, type ComplaintAnswerValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { GRIEVANCE_STATUS_OPTIONS, type GrievanceTicket } from '../../../graphql/grievance';

export const GRIEVANCE_ANSWER_FORM_ID = 'grievance-answer-form';

interface Props {
  ticket: GrievanceTicket;
  onSubmit: (values: ComplaintAnswerValues) => Promise<void>;
}

/**
 * The status and the answer, saved together: closing a grievance emails the
 * answer to the person who raised it, so it cannot close without one.
 */
export function GrievanceAnswerForm({ ticket, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeComplaintAnswerSchema(t), [t]);
  const { control, handleSubmit } = useForm<ComplaintAnswerValues>({
    resolver: zodResolver(schema),
    defaultValues: { status: ticket.status, resolution: ticket.resolution },
  });
  const status = useWatch({ control, name: 'status' });
  const closes = ['RESOLVED', 'REJECTED'].includes(status) && status !== ticket.status;
  return (
    <form id={GRIEVANCE_ANSWER_FORM_ID} noValidate onSubmit={handleSubmit(onSubmit)}>
      <Stack spacing={2}>
        <RhfSelect
          control={control}
          name="status"
          label={t('shell.common.status')}
          options={GRIEVANCE_STATUS_OPTIONS}
          data-testid="grievance-dialog-status"
        />
        <RhfTextField
          control={control}
          name="resolution"
          label={t('legal.grievance.resolutionNote')}
          hint={t('legal.grievance.resolutionHint')}
          multiline
          minRows={3}
        />
        {closes && <Alert severity="info">{t('legal.grievance.willEmail', { vars: { email: ticket.email } })}</Alert>}
      </Stack>
    </form>
  );
}
