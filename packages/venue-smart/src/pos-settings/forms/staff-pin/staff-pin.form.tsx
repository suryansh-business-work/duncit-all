import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../../pos/shared/copy';
import FormButtons from '../../../pos/shared/FormButtons';
import { PIN_MAX } from '../../../pos/shared/pin';
import { makeStaffPinSchema, STAFF_PIN_DEFAULTS, type StaffPinValues } from './staff-pin.types';

interface Props {
  onSubmit: (values: StaffPinValues) => Promise<void>;
  onCancel: () => void;
}

const PIN_INPUT = { htmlInput: { inputMode: 'numeric' as const, maxLength: PIN_MAX } };

/** Set a staff member's PIN: typed twice, hidden, never filled in by the browser. */
export default function StaffPinForm({ onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeStaffPinSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<StaffPinValues>({ resolver: zodResolver(schema), defaultValues: STAFF_PIN_DEFAULTS });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="staff-pin-form">
      <Typography variant="body2">{t('venueSmartWebPos.settings.staff.pinBody')}</Typography>
      <RhfTextField control={control} name="pin" type="password" autoComplete="new-password" label={t('venueSmartWebPos.settings.staff.pinNew')} slotProps={PIN_INPUT} />
      <RhfTextField control={control} name="confirm" type="password" autoComplete="new-password" label={t('venueSmartWebPos.settings.staff.pinConfirm')} slotProps={PIN_INPUT} />
      <FormButtons submitLabel={t('venueSmartWebPos.common.save')} busy={formState.isSubmitting} onCancel={onCancel} testId="staff-pin" />
    </Stack>
  );
}
