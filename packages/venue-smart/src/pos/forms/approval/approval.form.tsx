import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import type { PosStaff } from '../../pos.types';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { PIN_MAX } from '../../shared/pin';
import { approvalDefaults, makeApprovalSchema, type ApprovalValues } from './approval.types';

interface Props {
  /** Managers who can approve: active, with a PIN, not locked. */
  managers: readonly PosStaff[];
  /** What the last try failed with (a wrong PIN, a lock). */
  error: string | null;
  onSubmit: (values: ApprovalValues) => Promise<void>;
  onCancel: () => void;
}

/** The manager picks their name and types their PIN. The PIN field never autofills and is cleared after each try. */
export default function ApprovalForm({ managers, error, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeApprovalSchema(t), [t]);
  const { control, handleSubmit, resetField, formState } = useForm<ApprovalValues>({
    resolver: zodResolver(schema),
    defaultValues: approvalDefaults(managers),
  });
  const options = managers.map((staff) => ({ value: staff.id, label: staff.name }));
  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
    resetField('pin');
  });

  return (
    <Stack spacing={2} component="form" onSubmit={submit} noValidate data-testid="approval-form">
      <Typography variant="body2">{t('venueSmartWebPos.approval.body')}</Typography>
      {error ? (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      ) : null}
      <RhfSelect control={control} name="staff_id" label={t('venueSmartWebPos.approval.manager')} options={options} />
      <RhfTextField
        control={control}
        name="pin"
        type="password"
        label={t('venueSmartWebPos.approval.pin')}
        autoComplete="off"
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: PIN_MAX, 'data-testid': 'approval-pin' } }}
      />
      <FormButtons submitLabel={t('venueSmartWebPos.approval.approve')} busy={formState.isSubmitting} onCancel={onCancel} testId="approval" />
    </Stack>
  );
}
