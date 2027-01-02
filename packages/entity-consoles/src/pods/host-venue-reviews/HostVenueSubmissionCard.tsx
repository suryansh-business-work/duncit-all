import { Box, Button, Grid, Stack, Typography } from '@mui/material';
import MapIcon from '@mui/icons-material/Map';
import { useTranslation } from '@duncit/shell';
import Fact from '../../shared/Fact';
import SectionCard from '../../venues/detail/SectionCard';
import { fmtWhen } from '../monitoring/queries';
import type { HostVenueReview } from './queries';
import { PHOTO_SX } from './values';

/** What the host typed and uploaded. */
export default function HostVenueSubmissionCard({ review }: Readonly<{ review: HostVenueReview }>) {
  const { t } = useTranslation();
  const { row } = review;
  const facts = [
    { label: t('admin.hostVenueReviews.venueName'), value: row.venue_name },
    { label: t('admin.hostVenueReviews.address'), value: row.venue_address },
    { label: t('admin.hostVenueReviews.landmark'), value: review.landmark },
    { label: t('admin.hostVenueReviews.colCity'), value: row.city_name },
    { label: t('admin.hostVenueReviews.colHost'), value: row.host_name },
    { label: t('admin.hostVenueReviews.colPodDate'), value: fmtWhen(row.pod_date_time) },
    {
      label: t('admin.hostVenueReviews.commission'),
      value: t('admin.hostVenueReviews.commissionValue', { vars: { pct: review.commission_pct } }),
    },
  ];

  return (
    <SectionCard icon={<MapIcon color="primary" />} title={t('admin.hostVenueReviews.submitted')}>
      <Stack spacing={2}>
        <Grid container spacing={2}>
          {facts.map((fact) => (
            <Grid key={fact.label} size={{ xs: 12, sm: 6 }}>
              <Fact label={fact.label} value={fact.value} />
            </Grid>
          ))}
        </Grid>
        <Box>
          <Button size="small" variant="outlined" startIcon={<MapIcon />} href={review.maps_url} target="_blank" rel="noreferrer">
            {t('admin.hostVenueReviews.openInMaps')}
          </Button>
        </Box>
        <Typography variant="subtitle2" component="h3">
          {t('admin.hostVenueReviews.hostPhotos')}
        </Typography>
        {review.image_urls.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('admin.hostVenueReviews.noHostPhotos')}
          </Typography>
        ) : (
          <Grid container spacing={1}>
            {review.image_urls.map((url, index) => (
              <Grid key={url} size={{ xs: 6, md: 4 }}>
                <a href={url} target="_blank" rel="noreferrer">
                  <Box
                    component="img"
                    src={url}
                    alt={t('admin.hostVenueReviews.hostPhotoAlt', { vars: { n: index + 1 } })}
                    sx={PHOTO_SX}
                  />
                </a>
              </Grid>
            ))}
          </Grid>
        )}
      </Stack>
    </SectionCard>
  );
}
