import { Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import PlaceIcon from '@mui/icons-material/Place';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { venueImages, type VenueHostTerms } from '@duncit/utils';
import VenueCardMedia from './VenueCardMedia';
import VenueCardTerms from './VenueCardTerms';
import { useTranslation } from '../../i18n/useTranslation';

export interface ExploreVenue {
  id: string;
  venue_name: string;
  venue_type?: string | null;
  capacity?: number | null;
  cover_image_url?: string | null;
  gallery?: string[] | null;
  city?: string | null;
  locality?: string | null;
  pod_count?: number | null;
}

/** Venue row on the Venues discovery page — an image slider over every photo
 * the venue has, then name, type/capacity, location and live pod count, and for
 * a host the venue's minimums (`terms`), and a green "Fits your category" when
 * the host may pick it for a pod. Native twin: hosts-venues/VenueCard. */
export default function VenueExploreCard({
  venue,
  onOpen,
  terms,
}: Readonly<{ venue: ExploreVenue; onOpen: () => void; terms?: VenueHostTerms }>) {
  const { t } = useTranslation();
  const location = [venue.locality, venue.city].filter(Boolean).join(' · ');
  const meta = [
    venue.venue_type,
    venue.capacity ? t('mweb.venues.capacity', { vars: { capacity: venue.capacity } }) : null,
    venue.pod_count ? t('mweb.venues.podCount', { count: venue.pod_count }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card sx={{ p: 1 }}>
      {/* The slider owns its own taps (arrows must not navigate), so it sits
          outside the action area rather than inside it. */}
      <VenueCardMedia images={venueImages(venue)} venueName={venue.venue_name} onOpen={onOpen} />
      {/* The name block paints its own opaque surface under the photo's own
          18px corners, so a busy photo never reads through into the text.
          Native twin does the same. */}
      <CardActionArea onClick={onOpen} aria-label={venue.venue_name} data-testid={`venue-card-${venue.id}`} sx={{ borderRadius: '16px' }}>
        <Stack
          spacing={0.25}
          sx={{
            px: 1,
            pt: 1.25,
            pb: 0.75,
            position: 'relative',
            bgcolor: 'background.paper',
          }}
        >
          <Typography
            noWrap
            sx={{
              fontSize: '1rem',
              fontWeight: 600,
              color: "text.primary"
            }}>
            {venue.venue_name}
          </Typography>
          {meta && (
            <Typography variant="caption" noWrap sx={{
              color: "text.secondary"
            }}>
              {meta}
            </Typography>
          )}
          {location && (
            <Stack direction="row" spacing={0.5} sx={{
              alignItems: "center"
            }}>
              <PlaceIcon sx={{ fontSize: 13, color: 'text.secondary' }} />
              <Typography variant="caption" noWrap sx={{
                color: "text.secondary"
              }}>
                {location}
              </Typography>
            </Stack>
          )}
          {terms?.suits_host && (
            <Chip
              size="small"
              color="success"
              variant="outlined"
              icon={<CheckCircleIcon aria-hidden />}
              label={t('availability.hostTerms.fitsCategory')}
              data-testid={`venue-card-fits-${venue.id}`}
              sx={{ alignSelf: 'flex-start', mt: 0.5 }}
            />
          )}
          {terms && <VenueCardTerms venueId={venue.id} terms={terms} />}
        </Stack>
      </CardActionArea>
    </Card>
  );
}
