import { useApolloClient, useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Alert, Card, CardContent, Stack } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import {
  CLUB_ADMIN_CLUB_HOSTS_SUMMARY,
  CLUB_ADMIN_CLUB_HOSTS_TABLE,
  ClubHostsHeader,
  InactiveHostsAlert,
  clubHostColumns,
  useClubHostsTranslation,
  type ClubHostRow,
  type ClubHostsSummary,
} from '@duncit/club-hosts';

const getHostRowId = (host: ClubHostRow) => host.user_id;

/**
 * Club Admin › Your Clubs › Hosts — everyone who hosts this club's pods, how to
 * reach them, their last pod and this month's score. Hosts with no completed
 * pod inside Pod Settings' inactivity window are yellow, under a warning that
 * asks the club admin to get in touch. A row opens the host's own page. The
 * header, warning and columns are @duncit/club-hosts', shared with mWeb.
 */
export default function ClubAdminHostsPage() {
  const { t } = useClubHostsTranslation();
  const theme = useTheme();
  const { clubId = '' } = useParams();
  const navigate = useNavigate();
  const client = useApolloClient();
  const summary = useQuery<{ clubAdminClubHostsSummary: ClubHostsSummary }>(CLUB_ADMIN_CLUB_HOSTS_SUMMARY, {
    variables: { club_id: clubId },
    fetchPolicy: 'cache-and-network',
  });
  const fetchRows = useApolloTableFetch<ClubHostRow>(
    client,
    CLUB_ADMIN_CLUB_HOSTS_TABLE,
    'clubAdminClubHostsTable',
    { extraVariables: { club_id: clubId } },
    [clubId],
  );
  const data = summary.data?.clubAdminClubHostsSummary;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack spacing={2}>
          <ClubHostsHeader clubName={data?.club_name} backTo="/club-admin/clubs" />
          {summary.error && <Alert severity="error">{summary.error.message}</Alert>}
          {data && <InactiveHostsAlert summary={data} />}
          <DuncitTable<ClubHostRow>
            tableId="partners-club-admin-hosts"
            ariaLabel={t('clubAdmin.hosts.hostsAction')}
            columns={clubHostColumns(t)}
            fetchRows={fetchRows}
            getRowId={getHostRowId}
            onRowClick={(host) => navigate(`/club-admin/clubs/${clubId}/hosts/${host.user_id}`)}
            getRowStyle={(host) =>
              host.is_inactive ? { backgroundColor: alpha(theme.palette.warning.main, 0.1) } : undefined
            }
            emptyText={t('clubAdmin.hosts.noHosts')}
            searchPlaceholder={t('clubAdmin.hosts.search')}
          />
        </Stack>
      </CardContent>
    </Card>
  );
}
