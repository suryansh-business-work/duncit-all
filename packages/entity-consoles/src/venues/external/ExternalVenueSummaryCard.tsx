import { Box, Button, Grid, Stack, Typography } from '@mui/material';
import MapIcon from '@mui/icons-material/Map';
import { useTranslation } from '@duncit/shell';
import Fact from '../../shared/Fact';
import { fmtWhen } from '../../pods/monitoring/queries';
import { PHOTO_SX } from '../../pods/host-venue-reviews/values';
import SectionCard from '../detail/SectionCard';
import type { ExternalVenue } from './queries';

/** What the latest host said about the place, its totals and the hosts' photos. */
export default function ExternalVenueSummaryCard({ venue }: Readonly<{ venue: ExternalVenue }>) {
  const { t } = useTranslation();
  const { row } = venue;
  const facts = [
    { label: t('admin.externalVenues.address'), value: row.address },
    { label: t('admin.externalVenues.landmark'), value: venue.landmark },
    { label: t('admin.externalVenues.colCity'), value: row.city_name },
    { label: t('admin.externalVenues.colPods'), value: String(row.pods_count) },
    { label: t('admin.externalVenues.colHosts'), value: String(row.hosts_count) },
    { label: t('admin.externalVenues.colBooked'), value: String(row.booked_seats) },
    { label: t('admin.externalVenues.colAttended'), value: String(row.attended_seats) },
    { label: t('admin.externalVenues.firstUsed'), value: fmtWhen(row.first_used_at) },
    { label: t('admin.externalVenues.colLastUsed'), value: fmtWhen(row.last_used_at) },
  ];

  return (
    <SectionCard icon={<MapIcon color="primary" />} title={t('admin.externalVenues.summary')}>
      <Stack spacing={2}>
        <Grid container spacing={2}>
          {facts.map((fact) => (
            <Grid key={fact.label} size={{ xs: 12, sm: 6, md: 4 }}>
              <Fact label={fact.label} value={fact.value} />
            </Grid>
          ))}
        </Grid>
        <Box>
          <Button size="small" variant="outlined" startIcon={<MapIcon />} href={venue.maps_url} target="_blank" rel="noreferrer">
            {t('admin.externalVenues.openInMaps')}
          </Button>
        </Box>
        <Typography variant="subtitle2" component="h3">
          {t('admin.externalVenues.photos')}
        </Typography>
        {venue.image_urls.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('admin.externalVenues.noPhotos')}
          </Typography>
        ) : (
          <Grid container spacing={1}>
            {venue.image_urls.map((url, index) => (
              <Grid key={url} size={{ xs: 6, md: 3 }}>
                <a href={url} target="_blank" rel="noreferrer">
                  <Box component="img" src={url} alt={t('admin.externalVenues.photoAlt', { vars: { n: index + 1 } })} sx={PHOTO_SX} />
                </a>
              </Grid>
            ))}
          </Grid>
        )}
      </Stack>
    </SectionCard>
  );
}
