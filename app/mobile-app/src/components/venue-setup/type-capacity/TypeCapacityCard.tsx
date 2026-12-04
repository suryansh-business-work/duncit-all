import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text } from 'tamagui';
import {
  makeVenueTypeCapacitySchema,
  toVenueTypeCapacityInput,
  venueTypeCapacityValues,
  type VenueTypeCapacityValues,
} from '@duncit/forms/schemas';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueStatus } from '@/generated/graphql/graphql';
import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import { SetupSaveBar } from '@/components/venue-setup/SetupSaveBar';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { CapacityRows } from './CapacityRows';
import { VenueTypeField } from './VenueTypeField';

/**
 * Type, Capacity & Hours > the venue type and its spaces, saved through
 * `updateVenueSetup` with only these two fields after they pass the shared
 * rules. An approved venue keeps its type (the server refuses a change too).
 */
export function TypeCapacityCard({ venue, config, save }: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueTypeCapacitySchema(t), [t]);
  const defaults = useMemo(() => venueTypeCapacityValues(venue), [venue]);
  const form = useForm<VenueTypeCapacityValues, unknown, VenueTypeCapacityValues>({
    resolver: formResolver<VenueTypeCapacityValues>(schema),
    defaultValues: defaults,
  });
  const status = useSetupSave();
  const locked = venue.status === VenueStatus.Approved;

  const submit = async () => {
    if (!(await form.trigger(undefined, { shouldFocus: true }))) return;
    const values = form.getValues();
    await status.run(async () => {
      await save(toVenueTypeCapacityInput(values));
      form.reset(values);
    });
  };

  return (
    <SurfaceCard gap={16} testID="venue-type-capacity">
      {locked ? (
        <Text role="status" testID="venue-type-capacity-locked" fontSize={13} color="$muted">
          {t('partners.venueSetup.typeLocked')}
        </Text>
      ) : null}
      <VenueTypeField control={form.control} types={config.venue_types} locked={locked} />
      <CapacityRows
        control={form.control}
        errors={form.formState.errors}
        limit={config.capacity_item_limit}
      />
      <SetupSaveBar
        testID="venue-type-capacity"
        saving={status.saving}
        saved={status.saved}
        error={status.error}
        dirty={form.formState.isDirty}
        onSave={() => fireAndForget(submit())}
      />
    </SurfaceCard>
  );
}
