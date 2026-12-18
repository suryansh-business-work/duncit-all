import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';
import {
  makeVenueZoneWaitsSchema,
  toVenueZoneWaits,
  venueZoneWaitsDefaults,
  type VenueZoneWaits,
  type VenueZoneWaitsValues,
} from '@duncit/forms/schemas';
import type { EditableTableZone } from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * How long a table must look taken, or empty, before it changes. Every edit
 * answers through `onChange` at once (null while it is not a time the server
 * takes), so there is one Save for the boxes and their times.
 */
export function ZoneWaits({
  zone,
  onChange,
}: Readonly<{ zone: EditableTableZone; onChange: (waits: VenueZoneWaits | null) => void }>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueZoneWaitsSchema(t), [t]);
  const { control, subscribe } = useForm<VenueZoneWaitsValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: venueZoneWaitsDefaults(zone),
  });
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
    <YStack gap={12} testID="venue-smart-zone-waits">
      <FormTextField
        control={control}
        name="occupied_after_sec"
        label={t('venueSmartCameras.cameras.zones.occupiedAfter')}
        hint={t('venueSmartCameras.cameras.zones.occupiedAfterHint', {
          vars: { table: zone.label },
        })}
        keyboardType="number-pad"
        digitsOnly
        maxLength={3}
        required
      />
      <FormTextField
        control={control}
        name="vacant_after_sec"
        label={t('venueSmartCameras.cameras.zones.vacantAfter')}
        hint={t('venueSmartCameras.cameras.zones.vacantAfterHint')}
        keyboardType="number-pad"
        digitsOnly
        maxLength={4}
        required
      />
    </YStack>
  );
}
