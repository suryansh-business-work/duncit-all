import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import HostVenueReviewsTable from './HostVenueReviewsTable';
import { HOST_VENUE_REVIEWS_TABLE, type HostVenueReviewRow } from './queries';

/**
 * Pods console › Host venue reviews. A pod at a venue Duncit has not onboarded
 * is not sent to a venue: it waits here until someone checks that the place
 * exists and the host picked it correctly.
 */
export default function HostVenueReviewsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<HostVenueReviewRow>(client, HOST_VENUE_REVIEWS_TABLE, 'hostVenueReviewsTable');

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('admin.hostVenueReviews.title')} subtitle={t('admin.hostVenueReviews.subtitle')} />
      <HostVenueReviewsTable fetchRows={fetchRows} />
    </Stack>
  );
}
