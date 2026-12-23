import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import type { VenueComplaintStatus } from '@duncit/gql-types';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useReputationCopy } from '../../copy';
import { COMPLAINT_STATUSES } from '../../reputation.rules';
import FormActions from '../FormActions';
import { ASSIGNEE_MAX, makeComplaintSchema, NOTE_MAX, type ComplaintValues } from './complaint.types';

interface Props {
  status: VenueComplaintStatus;
  assignee: string;
  onSubmit: (values: ComplaintValues) => Promise<void>;
}

/** A complaint's status, who has it, and a new internal note only the venue's team sees. */
export default function ComplaintForm({ status, assignee, onSubmit }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const schema = useMemo(() => makeComplaintSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ComplaintValues>({ resolver: zodResolver(schema), defaultValues: { status, assignee, note: '' } });
  const options = COMPLAINT_STATUSES.map((value) => ({ value, label: t(`venueReputation.feedback.complaintStatus.${value}`) }));
  return (
    <Stack spacing={1.5} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="complaint-form">
      <RhfSelect control={control} name="status" label={t('venueReputation.feedback.statusLabel')} options={options} />
      <RhfTextField control={control} name="assignee" label={t('venueReputation.feedback.assignee')} hint={t('venueReputation.feedback.assigneeHint')} slotProps={{ htmlInput: { maxLength: ASSIGNEE_MAX } }} />
      <RhfTextField control={control} name="note" label={t('venueReputation.feedback.note')} hint={t('venueReputation.feedback.noteHint')} multiline minRows={2} slotProps={{ htmlInput: { maxLength: NOTE_MAX } }} />
      <FormActions submitLabel={t('venueReputation.feedback.update')} busy={formState.isSubmitting} testId="complaint" />
    </Stack>
  );
}
