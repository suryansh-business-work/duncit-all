import { Link as RouterLink, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import ExternalVenuePodsTable from './ExternalVenuePodsTable';
import ExternalVenueSummaryCard from './ExternalVenueSummaryCard';
import { EXTERNAL_VENUE, type ExternalVenue } from './queries';

/** One external venue: its totals, and every pod held there. */
export default function ExternalVenuePage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { data, loading, error } = useQuery<{ externalVenue: ExternalVenue }>(EXTERNAL_VENUE, {
    variables: { id },
    fetchPolicy: 'network-only',
  });
  const venue = data?.externalVenue;

  return (
    <Stack spacing={2.5}>
      <Box>
        <Button component={RouterLink} to="/external-venues" startIcon={<ArrowBackIcon />} size="small">
          {t('admin.externalVenues.back')}
        </Button>
      </Box>
      <PageHeader title={venue?.row.name ?? t('admin.externalVenues.title')} subtitle={venue?.row.city_name} />
      {error ? <Alert severity="error">{error.message}</Alert> : null}
      {loading ? <CircularProgress aria-label={t('admin.externalVenues.loading')} /> : null}
      {venue ? (
        <>
          <ExternalVenueSummaryCard venue={venue} />
          <Typography variant="h6" component="h2">
            {t('admin.externalVenues.podsTitle')}
          </Typography>
          <ExternalVenuePodsTable venueId={venue.row.id} />
        </>
      ) : null}
    </Stack>
  );
}
