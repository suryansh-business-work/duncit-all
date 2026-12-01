import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { SOCIAL_FOLLOWER_READS_TABLE, type SocialFollowerAccount, type SocialFollowerRead } from '../queries';
import { getReadColumns } from './log-columns';

interface Props {
  accounts: readonly SocialFollowerAccount[];
  /** Changes when an update ended, so the table reads again. */
  version: string;
}

const getRowId = (row: SocialFollowerRead) => row.id;

/** Every update of a list and every file: who asked, how it ended, how many were new, came back and left. */
export default function ReadLog({ accounts, version }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat();
  const fetchRows = useApolloTableFetch<SocialFollowerRead>(client, SOCIAL_FOLLOWER_READS_TABLE, 'socialFollowerReadsTable', {}, [version]);
  const columns = useMemo(
    () => getReadColumns({ accounts, formatDateTime, formatNumber: (value) => value.toLocaleString(locale) }, t),
    [accounts, formatDateTime, locale, t]
  );
  return (
    <DuncitTable<SocialFollowerRead>
      tableId="marketing-follower-reads"
      ariaLabel={t('marketing.followers.readsLabel')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.followers.readsEmpty')}
      searchPlaceholder={t('marketing.followers.readsSearch')}
      defaultSort={{ field: 'started_at', dir: 'desc' }}
    />
  );
}
