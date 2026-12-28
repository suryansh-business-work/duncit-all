import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Card, CardContent, Stack } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { isVenueTypeLocked } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import type { LoadedSetup } from '../../venue-setup-shared/VenueSetupBody';
import SetupSaveBar from '../../venue-setup-shared/SetupSaveBar';
import { useSetupSave } from '../../venue-setup-shared/useSetupSave';
import CapacityRows from './CapacityRows';
import VenueTypeField from './VenueTypeField';
import {
  makeVenueTypeCapacitySchema,
  toVenueTypeCapacityInput,
  venueTypeCapacityValues,
  type VenueTypeCapacityValues,
} from './type-capacity.types';

/**
 * Type, Capacity & Hours > the venue type and its spaces, saved through
 * `updateVenueSetup` with only these two fields after they pass the shared
 * rules. An approved venue keeps its type (the server refuses a change too).
 * The native app's TypeCapacityCard on mWeb.
 */
export default function TypeCapacityForm({ venue, config, save }: Readonly<LoadedSetup>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => zodResolver(makeVenueTypeCapacitySchema(t)) as unknown as Resolver<VenueTypeCapacityValues>,
    [t],
  );
  const form = useForm<VenueTypeCapacityValues>({ resolver, defaultValues: venueTypeCapacityValues(venue) });
  const status = useSetupSave();
  const locked = isVenueTypeLocked(venue);

  const submit = form.handleSubmit((values) =>
    status.run(async () => {
      await save(toVenueTypeCapacityInput(values));
      form.reset(values);
    }),
  );

  return (
    <Card variant="outlined" data-testid="venue-type-capacity">
      <CardContent>
        <form noValidate onSubmit={(event) => fireAndForget(submit(event), logs.mWeb, 'venueTypeCapacity', 'submit')}>
          <Stack spacing={2.5}>
            {locked && (
              <Alert severity="info" role="status" data-testid="venue-type-capacity-locked">
                {t('partners.venueSetup.typeLocked')}
              </Alert>
            )}
            <VenueTypeField control={form.control} types={config.venue_types} locked={locked} />
            <CapacityRows control={form.control} errors={form.formState.errors} limit={config.capacity_item_limit} />
            <SetupSaveBar
              testId="venue-type-capacity"
              saving={status.saving}
              saved={status.saved}
              error={status.error}
              dirty={form.formState.isDirty}
            />
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
