import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import { useTranslation } from '@/hooks/useTranslation';
import type { VenueTypeFormState } from './useVenueTypeForm';
import { VenueTypeField } from './VenueTypeField';

/**
 * What kind of place the venue is; its Save sits on the screen's pinned bar.
 * Web twin: VenueTypeForm in `@duncit/availability-calendar`.
 */
export function VenueTypeCard({
  config,
  typeForm,
}: Readonly<Pick<LoadedSetup, 'config'> & { typeForm: VenueTypeFormState }>) {
  const { t } = useTranslation();
  const { form, status, locked } = typeForm;

  return (
    <SurfaceCard gap={16} testID="venue-type-capacity">
      {locked ? (
        <Text role="status" testID="venue-type-capacity-locked" fontSize={13} color="$muted">
          {t('partners.venueSetup.typeLocked')}
        </Text>
      ) : null}
      <VenueTypeField control={form.control} types={config.venue_types} locked={locked} />
      {status.error ? (
        <Text role="alert" testID="venue-type-error" fontSize={13} color="$danger">
          {status.error}
        </Text>
      ) : null}
      {status.saved && !form.formState.isDirty ? (
        <Text role="status" testID="venue-type-saved" fontSize={13} color="$success">
          {t('partners.venueSetup.saved')}
        </Text>
      ) : null}
    </SurfaceCard>
  );
}
