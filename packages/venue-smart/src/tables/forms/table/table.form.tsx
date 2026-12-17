import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useFloorCopy } from '../../../common/copy';
import { makeVenueTableSchema, VENUE_TABLE_LIMITS, venueTableFormDefaults, type EditableVenueTable, type VenueTableFormValues } from './table.types';

interface Props {
  /** The table being edited, or null for a new one. */
  table: EditableVenueTable | null;
  /** The server's refusal of the last save, in words. */
  error: string;
  onSubmit: (values: VenueTableFormValues) => Promise<void>;
  onCancel: () => void;
}

/** A table's name, seats, area and floor, checked as the server checks them. */
export default function TableForm({ table, error, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeVenueTableSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<VenueTableFormValues>({
    resolver: zodResolver(schema),
    defaultValues: venueTableFormDefaults(table),
  });
  const busy = formState.isSubmitting;
  return (
    <Stack spacing={1} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="table-form">
      <RhfTextField
        control={control}
        name="label"
        label={t('venueSmartFloor.form.name')}
        hint={t('venueSmartFloor.form.nameHint')}
        required
        autoFocus
        slotProps={{ htmlInput: { maxLength: VENUE_TABLE_LIMITS.labelMax } }}
      />
      <RhfTextField
        control={control}
        name="seats"
        label={t('venueSmartFloor.form.seats')}
        required
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 2 } }}
      />
      <RhfTextField
        control={control}
        name="area"
        label={t('venueSmartFloor.form.area')}
        hint={t('venueSmartFloor.form.areaHint')}
        slotProps={{ htmlInput: { maxLength: VENUE_TABLE_LIMITS.textMax } }}
      />
      <RhfTextField
        control={control}
        name="floor"
        label={t('venueSmartFloor.form.floor')}
        hint={t('venueSmartFloor.form.floorHint')}
        slotProps={{ htmlInput: { maxLength: VENUE_TABLE_LIMITS.textMax } }}
      />
      {error ? (
        <Alert severity="error" role="alert" data-testid="table-form-error">
          {error}
        </Alert>
      ) : null}
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={busy} data-testid="table-form-cancel">
          {t('venueSmartFloor.form.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" disabled={busy} data-testid="table-form-submit">
          {t('venueSmartFloor.form.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
