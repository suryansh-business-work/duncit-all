import { useState } from 'react';
import NearMeIcon from '@mui/icons-material/NearMe';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import SectionHeader from '../../components/SectionHeader';
import VenueMapPreview from '../../components/VenueMapPreview';
import { useTranslation } from '../../i18n/useTranslation';
import { formatDistance, haversineKm } from '../../utils/distance';
import ClubVenueRow from './ClubVenueRow';

interface Props {
  venues: any[];
}

const addressParts = (venue: any) => [
  venue.venue_name,
  venue.address_line1,
  venue.address_line2,
  venue.locality,
  venue.city,
  venue.state,
  venue.postal_code,
  venue.country,
];

/** "Where we meet": a row per venue that opens it, then the picked venue's
 * address and map. Native twin: ClubMeetupVenuesSection. */
export default function ClubMeetupVenuesSection({ venues }: Readonly<Props>) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  if (venues.length === 0) return null;
  const selected = venues.find((venue) => venue.id === selectedId) ?? venues[0];

  const venueDistance = (venue: any): string | null => {
    if (!origin || typeof venue.lat !== 'number' || typeof venue.lng !== 'number') return null;
    return formatDistance(haversineKm(origin.lat, origin.lng, venue.lat, venue.lng));
  };

  const locateMe = () => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 }
    );
  };

  return (
    <Box data-testid="club-venues">
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <SectionHeader testId="club-venues-header" title={t('mweb.clubDetails.whereWeMeet')} />
        {!origin && (
          <DuncitButton
            data-testid="club-venues-locate"
            size="small"
            variant="text"
            startIcon={<NearMeIcon fontSize="small" />}
            disabled={locating}
            onClick={locateMe}
            sx={{ color: 'accent.main' }}
          >
            {locating ? t('mweb.clubDetails.locating') : t('mweb.details.showDistance')}
          </DuncitButton>
        )}
      </Stack>
      <Stack spacing={1.5} sx={{ mt: 1.5 }}>
        {venues.map((venue) => (
          <ClubVenueRow
            key={venue.id}
            venue={venue}
            distance={venueDistance(venue)}
            selected={venue.id === selected.id}
            onShowMap={venues.length > 1 ? () => setSelectedId(venue.id) : undefined}
          />
        ))}
      </Stack>
      <Typography data-testid="club-venue-address" variant="body2" sx={{ color: 'text.secondary', mt: 2, mb: 1 }}>
        {addressParts(selected).filter(Boolean).join(', ')}
      </Typography>
      <VenueMapPreview title={selected.venue_name} parts={addressParts(selected)} lat={selected.lat} lng={selected.lng} />
    </Box>
  );
}
