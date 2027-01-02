import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { toVenueSpaceInput, venueSpacesOf } from '@duncit/forms/schemas';
import { fireAndForget } from '@duncit/logs';
import type { UploadSurface } from '@duncit/media-picker';
import { Loader } from '@duncit/ui';
import { useHasPinnedBar } from '@duncit/ui/pinned-action';
import { isVenueTypeLocked, parseApiError } from '@duncit/utils';
import { setupLog } from './log';
import { UPDATE_VENUE_SPACES, VENUE_SPACES, VENUE_SPACES_CONFIG, type VenueSpacesInput } from './queries';
import VenueSpacesEditor from './VenueSpacesEditor';
import VenueTypeForm from './VenueTypeForm';

interface Props {
  venueId: string;
  surface: UploadSurface;
}

/**
 * Venue Options > Type & Capacity, on the Partner app and mWeb: what kind of
 * place it is, then its spaces. Each part saves on its own, at any venue
 * status; the native apps have the Tamagui twin.
 */
export default function VenueTypeSpaces({ venueId, surface }: Readonly<Props>) {
  const { t } = useTranslation();
  const pinned = useHasPinnedBar();
  // The type's Save sits beside "Add space" where the page pins its actions.
  const [saveSlot, setSaveSlot] = useState<HTMLElement | null>(null);
  const venueQuery = useQuery(VENUE_SPACES, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const configQuery = useQuery(VENUE_SPACES_CONFIG);
  const [update] = useMutation(UPDATE_VENUE_SPACES);
  const venue = venueQuery.data?.myVenue;
  const config = configQuery.data?.venueRegistrationConfig;
  const spaces = useMemo(() => venueSpacesOf(venue ?? {}), [venue]);
  const error = venueQuery.error ?? configQuery.error;

  const save = async (input: VenueSpacesInput) => {
    try {
      await update({ variables: { venue_id: venueId, input } });
    } catch (saveError) {
      setupLog.warn('venueSpaces', 'save', { error: saveError, venue_id: venueId });
      throw saveError;
    }
  };
  const retry = () => Promise.all([venueQuery.refetch(), configQuery.refetch()]);

  if (venue && config) {
    const locked = isVenueTypeLocked(venue);
    return (
      <Stack spacing={1.5} data-testid="venue-type-capacity">
        <Card variant="outlined">
          <CardContent>
            <VenueTypeForm
              venueType={venue.venue_type ?? ''}
              types={config.venue_types}
              locked={locked}
              onSave={(venue_type) => save({ venue_type })}
              saveSlot={pinned ? saveSlot : undefined}
            />
          </CardContent>
        </Card>
        <Card variant="outlined">
          <CardContent>
            <VenueSpacesEditor
              spaces={spaces}
              limits={config}
              surface={surface}
              barAction={pinned && !locked ? <Box ref={setSaveSlot} sx={{ display: 'contents' }} /> : undefined}
              onChange={(next) => save({ capacity_items: next.map((space) => toVenueSpaceInput(space)) })}
            />
          </CardContent>
        </Card>
      </Stack>
    );
  }
  if (!error && (venueQuery.loading || configQuery.loading)) return <Loader size={24} sx={{ py: 4 }} />;
  return (
    <Alert
      severity="error"
      data-testid="venue-type-capacity-load-error"
      action={
        <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(retry(), setupLog, 'venueSpaces', 'retry')}>
          {t('shell.common.retry')}
        </DuncitButton>
      }
    >
      {parseApiError(error, t('partners.venueSetup.loadFailed'))}
    </Alert>
  );
}
