import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { ownOptionLimitsOf } from '@duncit/forms/schemas';
import { fireAndForget, logs } from '@duncit/logs';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { useTranslation } from '../../i18n/useTranslation';
import StudioSearchField from '../studio-options/StudioSearchField';
import type { LoadedSetup } from '../venue-setup-shared/VenueSetupBody';
import SetupSaveBar from '../venue-setup-shared/SetupSaveBar';
import { useSetupSave } from '../venue-setup-shared/useSetupSave';
import AmenityGroup, { type AmenityGroupDef } from './AmenityGroup';

interface AmenityValues {
  amenities: string[];
  facilities: string[];
  security: string[];
}

/**
 * Amenities & Security: the three chip lists from `venueRegistrationConfig`
 * with one search over all of them, a few entries of the venue's own in each
 * (within the config's limits), saved through `updateVenueSetup` with only
 * these three lists — the native app's AmenitiesCard on mWeb.
 */
export default function AmenitiesCard({ venue, config, save }: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const limits = ownOptionLimitsOf(config);
  const form = useForm<AmenityValues>({
    defaultValues: { amenities: [...venue.amenities], facilities: [...venue.facilities], security: [...venue.security] },
  });
  const status = useSetupSave();
  const groups: AmenityGroupDef[] = [
    { name: 'amenities', label: t('partners.registerVenuePage.amenities'), hint: t('partners.venueSetup.amenitiesHint'), options: config.amenities },
    { name: 'facilities', label: t('partners.registerVenuePage.facilities'), hint: t('partners.venueSetup.facilitiesHint'), options: config.facilities },
    { name: 'security', label: t('partners.registerVenuePage.venueSecurity'), hint: t('partners.venueSetup.securityHint'), options: config.security },
  ];

  const submit = async () => {
    const values = form.getValues();
    await status.run(async () => {
      await save(values);
      form.reset(values);
    });
  };

  return (
    <Card variant="outlined" data-testid="venue-amenities">
      <CardContent>
        <Stack spacing={2}>
          <StudioSearchField
            value={search}
            onChange={setSearch}
            copy={{
              label: t('partners.registerVenuePage.searchAmenities'),
              placeholder: t('partners.registerVenuePage.searchAmenities'),
              clear: t('partners.registerVenuePage.clearAmenitySearch'),
              testId: 'venue-amenities-search',
            }}
          />
          {groups.map((group) => (
            <Controller
              key={group.name}
              control={form.control}
              name={group.name}
              render={({ field }) => (
                <AmenityGroup group={group} value={field.value} onChange={field.onChange} search={search} limits={limits} />
              )}
            />
          ))}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('partners.venueSetup.amenitiesFootnote')}
          </Typography>
          <PinnedAction testId="venue-amenities-bar">
            <SetupSaveBar
              testId="venue-amenities"
              saving={status.saving}
              saved={status.saved}
              error={status.error}
              dirty={form.formState.isDirty}
              onSave={() => fireAndForget(submit(), logs.mWeb, 'venueAmenities', 'save')}
            />
          </PinnedAction>
        </Stack>
      </CardContent>
    </Card>
  );
}
