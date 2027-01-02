import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import GroupsIcon from '@mui/icons-material/GroupsRounded';
import PlaceIcon from '@mui/icons-material/PlaceRounded';
import { Box, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { comingUpCount, mapDirectionsUrl } from '@duncit/utils';
import PodMetaRow from '../../components/pod-details/PodMetaRow';
import VenueMapPreview from '../../components/VenueMapPreview';
import type { SchedulePod } from '../../components/public-page/PodsScheduleBlock';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { VENUE_PODS } from '../venues-page/VenuePodsSection';
import type { PublicVenue } from './queries';
import { addressParts } from './venueDetailsHelpers';

const DIVIDER = <Box sx={{ borderTop: '1px dashed', borderColor: 'divider' }} />;
const LINK_SX = { minHeight: 32, px: 0, minWidth: 0, fontWeight: 700 } as const;

/** Where the venue is, how many it holds and what is coming up, on one card.
 * The map opens on request. Native twin: details/venue/VenueInfoCard. */
export default function VenueInfoCard({ venue }: Readonly<{ venue: PublicVenue }>) {
  const { t } = useTranslation();
  const [mapOpen, setMapOpen] = useState(false);
  const { data } = useQuery<{ pods: SchedulePod[] }>(VENUE_PODS, { variables: { venueId: venue.id } });
  const parts = addressParts(venue);
  const address = parts.map((part) => part?.trim()).filter(Boolean).join(', ');
  const query = venue.lat != null && venue.lng != null ? `${venue.lat},${venue.lng}` : address;
  const coming = comingUpCount(data?.pods ?? []);
  const showPeople = venue.capacity > 0 || coming > 0;
  if (!query && !showPeople) return null;

  return (
    <Stack data-testid="venue-info-card" spacing={2} divider={DIVIDER} sx={{ ...SURFACE_SX, p: 2 }}>
      {query && (
        <PodMetaRow icon={<PlaceIcon />} testId="venue-info-place">
          {address && (
            <Typography data-testid="venue-info-address" sx={{ fontWeight: 700 }}>
              {address}
            </Typography>
          )}
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center' }}>
            <DuncitButton data-testid="venue-info-map" variant="text" size="small" aria-expanded={mapOpen} onClick={() => setMapOpen((open) => !open)} sx={LINK_SX}>
              {t('mweb.venueDetailsPage.map')}
            </DuncitButton>
            <Link data-testid="venue-info-directions" href={mapDirectionsUrl(query)} target="_blank" rel="noopener noreferrer" variant="body2" underline="hover" sx={{ fontWeight: 700 }}>
              {t('mweb.venueDetailsPage.directions')}
            </Link>
          </Stack>
          {mapOpen && <VenueMapPreview title={venue.venue_name} parts={parts} lat={venue.lat} lng={venue.lng} />}
        </PodMetaRow>
      )}
      {showPeople && (
        <PodMetaRow icon={<GroupsIcon />} testId="venue-info-people">
          {venue.capacity > 0 && (
            <Typography sx={{ fontWeight: 700 }}>
              {t('mweb.venueDetailsPage.upTo', { vars: { capacity: venue.capacity } })}
            </Typography>
          )}
          {coming > 0 && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('mweb.venueDetailsPage.podsComing', { count: coming })}
            </Typography>
          )}
        </PodMetaRow>
      )}
    </Stack>
  );
}
