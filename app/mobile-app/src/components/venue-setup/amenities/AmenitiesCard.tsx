import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { ownOptionLimitsOf } from '@duncit/forms/schemas';

import { StudioSearchField } from '@/components/studio-options/StudioSearchField';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { LoadedSetup } from '@/components/venue-setup/VenueSetupBody';
import { PinnedActions } from '@/components/PinnedActions';
import { SetupSaveBar } from '@/components/venue-setup/SetupSaveBar';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { AmenityGroup, type AmenityGroupDef } from './AmenityGroup';

interface AmenityValues {
  amenities: string[];
  facilities: string[];
  security: string[];
}

/**
 * Amenities & Security: the three chip lists from `venueRegistrationConfig`
 * with one search over all of them, a few entries of the venue's own in each
 * (within the config's limits), saved through `updateVenueSetup` with only
 * these three lists — the Tamagui twin of the Partner app's AmenitiesSection.
 */
export function AmenitiesCard({ venue, config, save }: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const limits = ownOptionLimitsOf(config);
  const form = useForm<AmenityValues>({
    defaultValues: {
      amenities: [...venue.amenities],
      facilities: [...venue.facilities],
      security: [...venue.security],
    },
  });
  const status = useSetupSave();
  const groups: AmenityGroupDef[] = [
    {
      name: 'amenities',
      label: t('partners.registerVenuePage.amenities'),
      hint: t('partners.venueSetup.amenitiesHint'),
      options: config.amenities,
    },
    {
      name: 'facilities',
      label: t('partners.registerVenuePage.facilities'),
      hint: t('partners.venueSetup.facilitiesHint'),
      options: config.facilities,
    },
    {
      name: 'security',
      label: t('partners.registerVenuePage.venueSecurity'),
      hint: t('partners.venueSetup.securityHint'),
      options: config.security,
    },
  ];

  const submit = async () => {
    const values = form.getValues();
    await status.run(async () => {
      await save(values);
      form.reset(values);
    });
  };

  return (
    <SurfaceCard gap={spacing.lg} testID="venue-amenities">
      <StudioSearchField
        value={search}
        onChange={setSearch}
        copy={{
          label: t('partners.registerVenuePage.searchAmenities'),
          placeholder: t('partners.registerVenuePage.searchAmenities'),
          clear: t('partners.registerVenuePage.clearAmenitySearch'),
          testID: 'venue-amenities-search',
        }}
      />
      {groups.map((group) => (
        <Controller
          key={group.name}
          control={form.control}
          name={group.name}
          render={({ field }) => (
            <AmenityGroup
              group={group}
              value={field.value}
              onChange={field.onChange}
              search={search}
              limits={limits}
            />
          )}
        />
      ))}
      <Text fontSize={12} color="$muted">
        {t('partners.venueSetup.amenitiesFootnote')}
      </Text>
      <PinnedActions>
        <SetupSaveBar
          testID="venue-amenities"
          saving={status.saving}
          saved={status.saved}
          error={status.error}
          dirty={form.formState.isDirty}
          onSave={() => fireAndForget(submit())}
        />
      </PinnedActions>
    </SurfaceCard>
  );
}
