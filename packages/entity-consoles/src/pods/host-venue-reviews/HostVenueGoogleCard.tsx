import { Box, Grid, Link, Stack, Typography } from '@mui/material';
import PlaceIcon from '@mui/icons-material/Place';
import { useTranslation } from '@duncit/shell';
import SectionCard from '../../venues/detail/SectionCard';
import type { HostVenueGooglePlace } from './queries';
import { CLOSED_KEYS, PHOTO_SX } from './values';
import { GOOGLE_MAPS_ATTRIBUTION } from '@duncit/utils';

/**
 * Google's record of the place, read live on every visit: Google's terms let
 * Duncit keep the place id only, and require the "Google Maps" attribution and
 * each photo's author beside what is shown.
 */
export default function HostVenueGoogleCard({ place }: Readonly<{ place: HostVenueGooglePlace | null }>) {
  const { t } = useTranslation();
  const closedKey = CLOSED_KEYS[place?.business_status ?? ''];

  return (
    <SectionCard icon={<PlaceIcon color="primary" />} title={t('admin.hostVenueReviews.googleRecord')}>
      {place === null ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('admin.hostVenueReviews.noGoogleRecord')}
        </Typography>
      ) : (
        <Stack spacing={1.5}>
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {place.name}
            </Typography>
            <Typography variant="body2">{place.address}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {place.is_business ? t('admin.hostVenueReviews.businessListing') : t('admin.hostVenueReviews.addressOnly')}
            </Typography>
            {closedKey ? (
              <Typography variant="body2" sx={{ color: 'error.main', fontWeight: 700 }}>
                {t(closedKey)}
              </Typography>
            ) : null}
            {place.maps_url ? (
              <Link href={place.maps_url} target="_blank" rel="noreferrer" variant="body2">
                {t('admin.hostVenueReviews.openInMaps')}
              </Link>
            ) : null}
          </Box>
          <Grid container spacing={1}>
            {place.photos.map((photo) => (
              <Grid key={photo.url} size={{ xs: 6, md: 4 }}>
                <Box component="img" src={photo.url} alt={place.name} sx={PHOTO_SX} />
                <Link href={photo.author_url ?? undefined} target="_blank" rel="noreferrer" variant="caption" underline="hover">
                  {photo.author_name}
                </Link>
              </Grid>
            ))}
          </Grid>
          <Typography variant="caption" translate="no" sx={{ color: 'text.secondary' }}>
            {GOOGLE_MAPS_ATTRIBUTION}
          </Typography>
        </Stack>
      )}
    </SectionCard>
  );
}
