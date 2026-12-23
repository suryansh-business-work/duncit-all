import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { CHOOSE_GOOGLE_LOCATION, GOOGLE_LOCATIONS } from '../reputation.documents';
import { OWNER_ONLY } from '../reputation.rules';
import { GOOGLE_REFRESH } from './googleRefresh';

/** The locations the connected Google account manages, to map one to this venue. */
export default function GoogleLocations({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(GOOGLE_LOCATIONS, { variables: { venue_id: venueId } });
  const [choose] = useMutation(CHOOSE_GOOGLE_LOCATION, { refetchQueries: GOOGLE_REFRESH });
  const action = useSmartAction(t, 'venueReputation.google.failed', 'reputation.google.location', OWNER_ONLY);
  const locations = data?.venueGoogleLocations ?? null;
  return (
    <Stack spacing={1} data-testid="reputation-google-locations">
      <Typography variant="subtitle2" component="h4">
        {t('venueReputation.google.chooseLocation')}
      </Typography>
      <LoadState loading={!locations} error={locations ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.google.locations')} testId="reputation-google-locations">
        {locations?.length === 0 ? <Typography variant="body2">{t('venueReputation.google.noLocations')}</Typography> : null}
        {locations?.map((location) => (
          <Stack key={location.location_name} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }} data-testid="reputation-google-location-row">
            <Stack spacing={0.25}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {location.title}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {location.address}
              </Typography>
              {location.verified ? null : <Chip size="small" color="warning" label={t('venueReputation.google.unverified')} sx={{ alignSelf: 'flex-start' }} />}
            </Stack>
            <DuncitButton
              size="small"
              variant="outlined"
              disabled={action.busy}
              onClick={() => action.run(() => choose({ variables: { venue_id: venueId, location_name: location.location_name } }))}
              aria-label={`${t('venueReputation.google.use')}: ${location.title}`}
            >
              {t('venueReputation.google.use')}
            </DuncitButton>
          </Stack>
        ))}
      </LoadState>
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="reputation-google-location-error">
          {action.error}
        </Alert>
      ) : null}
    </Stack>
  );
}
