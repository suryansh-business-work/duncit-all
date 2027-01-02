import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import ExternalVenuesTable from './ExternalVenuesTable';
import { EXTERNAL_VENUES_TABLE, type ExternalVenueRow } from './queries';

/**
 * Venues console › External venues: places hosts run pods at that Duncit has not
 * onboarded, so the team can see which ones are used and bring them on board.
 */
export default function ExternalVenuesPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const fetchRows = useApolloTableFetch<ExternalVenueRow>(client, EXTERNAL_VENUES_TABLE, 'externalVenuesTable');

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('admin.externalVenues.title')} subtitle={t('admin.externalVenues.subtitle')} />
      <ExternalVenuesTable fetchRows={fetchRows} onOpen={(row) => navigate(`/external-venues/${row.id}`)} />
    </Stack>
  );
}
