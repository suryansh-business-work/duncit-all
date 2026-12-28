import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text } from 'tamagui';
import { makeVenueTypeSchema, type VenueTypeValues } from '@duncit/forms/schemas';
import { isVenueTypeLocked } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import { SetupSaveBar } from '@/components/venue-setup/SetupSaveBar';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { VenueTypeField } from './VenueTypeField';

/**
 * What kind of place the venue is, saved on its own. An approved venue keeps
 * its type (the server refuses a change too). Web twin: VenueTypeForm in
 * `@duncit/availability-calendar`.
 */
export function VenueTypeCard({ venue, config, save }: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueTypeSchema(t), [t]);
  const form = useForm<VenueTypeValues, unknown, VenueTypeValues>({
    resolver: formResolver<VenueTypeValues>(schema),
    defaultValues: { venue_type: venue.venue_type ?? '' },
  });
  const status = useSetupSave();
  const locked = isVenueTypeLocked(venue);

  const submit = form.handleSubmit((values) =>
    status.run(async () => {
      await save({ venue_type: values.venue_type });
      form.reset(values);
    }),
  );

  return (
    <SurfaceCard gap={16} testID="venue-type-capacity">
      {locked ? (
        <Text role="status" testID="venue-type-capacity-locked" fontSize={13} color="$muted">
          {t('partners.venueSetup.typeLocked')}
        </Text>
      ) : null}
      <VenueTypeField control={form.control} types={config.venue_types} locked={locked} />
      {locked ? null : (
        <SetupSaveBar
          testID="venue-type"
          saving={status.saving}
          saved={status.saved && !form.formState.isDirty}
          error={status.error}
          dirty={form.formState.isDirty}
          onSave={() => fireAndForget(submit())}
        />
      )}
    </SurfaceCard>
  );
}
