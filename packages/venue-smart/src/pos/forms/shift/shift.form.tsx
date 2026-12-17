import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import {
  CLOSE_SHIFT_DEFAULTS,
  makeCloseShiftSchema,
  makeOpenShiftSchema,
  OPEN_SHIFT_DEFAULTS,
  SHIFT_NOTE_MAX,
  type CloseShiftValues,
  type OpenShiftValues,
} from './shift.types';

const MONEY_INPUT = { htmlInput: { inputMode: 'decimal' as const } };

/** Open the till with the cash in the drawer. */
export function OpenShiftForm({ onSubmit }: Readonly<{ onSubmit: (values: OpenShiftValues) => Promise<void> }>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeOpenShiftSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<OpenShiftValues>({ resolver: zodResolver(schema), defaultValues: OPEN_SHIFT_DEFAULTS });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="open-shift-form">
      <RhfTextField
        control={control}
        name="opening_cash"
        label={t('venueSmartWebPos.shift.openingCash')}
        hint={t('venueSmartWebPos.shift.openingHint')}
        slotProps={MONEY_INPUT}
      />
      <FormButtons submitLabel={t('venueSmartWebPos.shift.open')} busy={formState.isSubmitting} testId="open-shift" />
    </Stack>
  );
}

/** Close the till with the cash counted. */
export function CloseShiftForm({ onSubmit, onCancel }: Readonly<{ onSubmit: (values: CloseShiftValues) => Promise<void>; onCancel: () => void }>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeCloseShiftSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<CloseShiftValues>({ resolver: zodResolver(schema), defaultValues: CLOSE_SHIFT_DEFAULTS });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="close-shift-form">
      <RhfTextField control={control} name="counted_cash" label={t('venueSmartWebPos.shift.counted')} slotProps={MONEY_INPUT} />
      <RhfTextField
        control={control}
        name="note"
        label={t('venueSmartWebPos.shift.note')}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: SHIFT_NOTE_MAX } }}
      />
      <FormButtons submitLabel={t('venueSmartWebPos.shift.close')} busy={formState.isSubmitting} onCancel={onCancel} testId="close-shift" />
    </Stack>
  );
}
