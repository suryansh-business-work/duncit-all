import { useId, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HistoryIcon from '@mui/icons-material/History';
import { Alert, Box, ButtonBase, Skeleton, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { SAVED_HOST_VENUES_PREVIEW, savedHostVenueStatusKey, type SavedHostVenue } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../../theme';
import { MY_HOST_VENUES } from './queries';

interface Props {
  /** The saved venue the form was filled from, or '' for none. */
  picked: string;
  onPick: (venue: SavedHostVenue) => void;
}

/** The host's own past venues: one tap fills the form. A host with none sees
 * nothing here. Native twin: SavedVenuePicker. */
export default function SavedVenuePicker({ picked, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [all, setAll] = useState(false);
  const { data, loading, error, refetch } = useQuery(MY_HOST_VENUES, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myHostVenues ?? [];

  if (!data && loading) return <Skeleton variant="rounded" height={64} data-testid="own-venue-saved-loading" />;
  if (!data && error) {
    const retry = () => {
      refetch().catch((err: unknown) => logs.mWeb.warn('create-pod', 'savedVenuesRetry', { error: err }));
    };
    return (
      <Alert
        severity="info"
        data-testid="own-venue-saved-error"
        action={
          <DuncitButton variant="text" size="small" onClick={retry}>
            {t('mweb.createPod.ownVenue.saved.retry')}
          </DuncitButton>
        }
      >
        {t('mweb.createPod.ownVenue.saved.loadFailed')}
      </Alert>
    );
  }
  if (venues.length === 0) return null;

  return (
    <Stack data-testid="own-venue-saved" role="group" aria-labelledby={titleId} spacing={1}>
      <Box>
        <Typography id={titleId} variant="subtitle2" component="h3">
          {t('mweb.createPod.ownVenue.saved.title')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.createPod.ownVenue.saved.hint')}
        </Typography>
      </Box>
      {(all ? venues : venues.slice(0, SAVED_HOST_VENUES_PREVIEW)).map((venue) => {
        const selected = venue.id === picked;
        const where = venue.address || (venue.google_place_id ? t('mweb.createPod.ownVenue.saved.onGoogle') : '');
        return (
          <ButtonBase
            key={venue.id}
            data-testid={`own-venue-saved-${venue.id}`}
            aria-pressed={selected}
            onClick={() => onPick(venue)}
            sx={{
              ...SURFACE_SX,
              ...(selected ? { borderColor: 'primary.main' } : {}),
              width: '100%',
              minHeight: 56,
              px: 1.5,
              py: 1,
              gap: 1.5,
              justifyContent: 'flex-start',
              textAlign: 'left',
            }}
          >
            <Box aria-hidden sx={{ display: 'grid', placeItems: 'center', color: selected ? 'primary.main' : 'text.secondary' }}>
              {selected ? <CheckCircleIcon /> : <HistoryIcon />}
            </Box>
            <Stack sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {venue.name}
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
                {where}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t(savedHostVenueStatusKey(venue.review_status))}
              </Typography>
            </Stack>
          </ButtonBase>
        );
      })}
      {venues.length > SAVED_HOST_VENUES_PREVIEW ? (
        <Box>
          <DuncitButton
            data-testid="own-venue-saved-more"
            variant="text"
            size="small"
            aria-expanded={all}
            onClick={() => setAll((value) => !value)}
          >
            {all
              ? t('mweb.createPod.ownVenue.saved.showLess')
              : t('mweb.createPod.ownVenue.saved.showAll', { vars: { count: venues.length } })}
          </DuncitButton>
        </Box>
      ) : null}
    </Stack>
  );
}
