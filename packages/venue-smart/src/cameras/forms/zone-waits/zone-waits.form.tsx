import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import type { EditableTableZone } from '@duncit/utils';
import { useFloorCopy } from '../../../common/copy';
import { makeVenueZoneWaitsSchema, toVenueZoneWaits, venueZoneWaitsDefaults, type VenueZoneWaits, type VenueZoneWaitsValues } from './zone-waits.types';

interface Props {
  zone: EditableTableZone;
  onChange: (waits: VenueZoneWaits | null) => void;
}

/**
 * How long a table must look taken, or empty, before it changes. Every edit
 * answers through `onChange` at once (null while it is not a time the server
 * takes), so there is one Save for the boxes and their times.
 */
export default function ZoneWaitsForm({ zone, onChange }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeVenueZoneWaitsSchema(t), [t]);
  const { control, subscribe } = useForm<VenueZoneWaitsValues>({ resolver: zodResolver(schema), mode: 'onChange', defaultValues: venueZoneWaitsDefaults(zone) });
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values }) => {
          const read = schema.safeParse(values);
          onChange(read.success ? toVenueZoneWaits(read.data) : null);
        },
      }),
    [subscribe, schema, onChange],
  );
  return (
    <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }} data-testid="camera-zones-waits">
      <RhfTextField
        control={control}
        name="occupied_after_sec"
        label={t('venueSmartCameras.cameras.zones.occupiedAfter')}
        hint={t('venueSmartCameras.cameras.zones.occupiedAfterHint', { vars: { table: zone.label } })}
        required
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 3 } }}
      />
      <RhfTextField
        control={control}
        name="vacant_after_sec"
        label={t('venueSmartCameras.cameras.zones.vacantAfter')}
        hint={t('venueSmartCameras.cameras.zones.vacantAfterHint')}
        required
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
      />
    </Box>
  );
}
