import { useCallback, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Alert, Stack } from '@mui/material';
import {
  CLUB_ADMIN_CLUB_HOSTS_SUMMARY,
  CLUB_ADMIN_CLUB_HOSTS_TABLE,
  ClubHostsHeader,
  InactiveHostsAlert,
  type ClubHostRow,
  type ClubHostsSummary,
} from '@duncit/club-hosts';
import { useDebouncedValue } from '@duncit/ui';
import PagedListBody from '../../components/club-admin/PagedListBody';
import { usePagedRows } from '../../components/club-admin/usePagedRows';
import SearchPillField from '../pod-list/SearchPillField';
import ClubHostRowCard from './ClubHostRowCard';
import { useTranslation } from '../../i18n/useTranslation';

const PAGE_SIZE = 20;

/**
 * Club Studio › a club › Hosts — everyone who hosts this club's pods, how to
 * reach them, their last pod and this month's score, under the inactive-hosts
 * warning. The Partners console's Club Admin › Hosts page on the phone: the
 * same queries, header, warning and wording from @duncit/club-hosts (rule 27),
 * with "Load more" in place of the console's table pager. The server proves the
 * caller administers this club before reading a single host.
 */
export default function ClubHostsPage() {
  const { t } = useTranslation();
  const { clubId = '' } = useParams();
  const navigate = useNavigate();
  const summary = useQuery<{ clubAdminClubHostsSummary: ClubHostsSummary }>(CLUB_ADMIN_CLUB_HOSTS_SUMMARY, {
    variables: { club_id: clubId },
    fetchPolicy: 'cache-and-network',
  });
  const data = summary.data?.clubAdminClubHostsSummary;
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 300);
  const variables = useCallback(
    (page: number) => ({ club_id: clubId, query: { page, page_size: PAGE_SIZE, search: term || undefined } }),
    [clubId, term],
  );
  const list = usePagedRows<ClubHostRow>({
    document: CLUB_ADMIN_CLUB_HOSTS_TABLE,
    field: 'clubAdminClubHostsTable',
    variables,
  });

  return (
    <Stack data-testid="club-hosts-page" spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }}>
      <ClubHostsHeader clubName={data?.club_name} backTo="/clubs/manage" />
      {summary.error && <Alert data-testid="club-hosts-error" severity="error">{summary.error.message}</Alert>}
      {data && <InactiveHostsAlert summary={data} />}
      <SearchPillField
        value={search}
        onChange={setSearch}
        placeholder={t('clubAdmin.hosts.search')}
        ariaLabel={t('clubAdmin.hosts.search')}
        enterKeyHint="search"
        testId="club-hosts-search"
      />
      <PagedListBody
        separate
        loading={list.loading}
        error={list.error}
        count={list.rows.length}
        hasMore={list.hasMore}
        emptyText={t('clubAdmin.hosts.noHosts')}
        onLoadMore={list.loadMore}
      >
        {list.rows.map((host) => (
          <ClubHostRowCard
            key={host.user_id}
            host={host}
            onOpen={(row) => navigate(`/clubs/${clubId}/hosts/${row.user_id}`)}
          />
        ))}
      </PagedListBody>
    </Stack>
  );
}
