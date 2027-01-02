import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { REASON_MAX } from '../../shared/pin';
import { makeReasonSchema, REASON_DEFAULTS, type ReasonValues } from './reason.types';

interface Props {
  /** One line on what happens. */
  body: string;
  submitLabel: string;
  testId: string;
  /** The step takes something away: its button is a red outline. */
  danger?: boolean;
  onSubmit: (values: ReasonValues) => Promise<void>;
  onCancel: () => void;
}

/** A step that needs a reason: what it does, the reason, and the one button. */
export default function ReasonForm({ body, submitLabel, testId, danger, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeReasonSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ReasonValues>({ resolver: zodResolver(schema), defaultValues: REASON_DEFAULTS });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid={`${testId}-form`}>
      <Typography variant="body2">{body}</Typography>
      <RhfTextField
        control={control}
        name="reason"
        label={t('venueSmartWebPos.common.reasonLabel')}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: REASON_MAX } }}
      />
      <FormButtons submitLabel={submitLabel} busy={formState.isSubmitting} onCancel={onCancel} testId={testId} danger={danger} />
    </Stack>
  );
}
