import { useWatch } from 'react-hook-form';
import { Alert, Divider, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { makeComplaintAnswerSchema, type ComplaintAnswerValues } from '@duncit/forms/schemas';
import EventTimeline from '../../../components/EventTimeline';
import FormDialog from '../../../components/FormDialog';
import InfoRows from '../../../components/InfoRows';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import { codeLabel, codeOptions } from '../../../lib/status';
import { COMPLAINT_CATEGORY_KEYS, COMPLAINT_STATUS_KEYS } from '../complaints';
import type { StoreComplaint } from '../queries';

interface ComplaintAnswerFormProps {
  complaint: StoreComplaint;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: ComplaintAnswerValues) => Promise<void>;
}

/**
 * One complaint, what the shopper wrote (never editable), and the store's
 * answer. The answer and the status are saved together because closing it
 * emails both to the shopper at once.
 */
export default function ComplaintAnswerForm({ complaint, busy, onClose, onSubmit }: Readonly<ComplaintAnswerFormProps>) {
  const { formatDateTime } = useDateFormat();
  const { t, form } = useSchemaForm<ComplaintAnswerValues>(makeComplaintAnswerSchema, {
    status: complaint.status,
    resolution: complaint.resolution,
  });
  const { control, handleSubmit } = form;
  const status = useWatch({ control, name: 'status' });
  const when = (value: string) => formatDateTime(new Date(value));
  const closes = (status === 'RESOLVED' || status === 'REJECTED') && status !== complaint.status;
  const facts = [
    { key: 'name', label: t('ecommPortal.common.buyer'), value: complaint.name },
    { key: 'email', label: t('shell.common.email'), value: complaint.email },
    { key: 'phone', label: t('shell.common.phone'), value: complaint.phone },
    { key: 'category', label: t('ecommPortal.complaints.about'), value: codeLabel(COMPLAINT_CATEGORY_KEYS, complaint.category, t) },
    { key: 'order', label: t('shell.common.order'), value: complaint.order_no || t('ecommPortal.complaints.noOrder') },
    {
      key: 'ack',
      label: t('ecommPortal.complaints.acknowledged'),
      value: complaint.acknowledged_at ? when(complaint.acknowledged_at) : t('ecommPortal.complaints.notAcknowledged'),
    },
    { key: 'due', label: t('ecommPortal.complaints.decideBy'), value: when(complaint.redress_due_at) },
  ];
  // The server keeps the history oldest first; the list reads newest first.
  const events = [...complaint.history].reverse().map((event) => ({
    key: `${event.at}-${event.status}`,
    title: codeLabel(COMPLAINT_STATUS_KEYS, event.status, t),
    note: event.note,
    meta: [event.by_name, when(event.at)].filter(Boolean).join(' · '),
  }));

  return (
    <FormDialog formId="complaint-answer-form" title={`${complaint.grievance_no} · ${complaint.subject}`} busy={busy} onClose={onClose} onSubmit={handleSubmit(onSubmit)}>
      <Stack spacing={2}>
        <InfoRows lines={facts} />
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
          {complaint.description}
        </Typography>
        <Divider />
        <RhfSelect control={control} name="status" label={t('shell.common.status')} options={codeOptions(COMPLAINT_STATUS_KEYS, t)} />
        <RhfTextField control={control} name="resolution" label={t('ecommPortal.complaints.answer')} multiline minRows={3} hint={t('ecommPortal.complaints.answerHint')} />
        {closes && <Alert severity="info">{t('ecommPortal.complaints.willEmail', { vars: { email: complaint.email } })}</Alert>}
        <EventTimeline events={events} ariaLabel={t('ecommPortal.complaints.history')} />
      </Stack>
    </FormDialog>
  );
}
