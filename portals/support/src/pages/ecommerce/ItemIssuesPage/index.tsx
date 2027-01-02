import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, type TableQueryState } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { ITEM_TICKETS, type ItemTicketPage, type ItemTicketRow } from '../../../graphql/ecommerce';
import { supportListVars } from '../../../lib/supportTable';
import { useSupportSocket } from '../../../lib/useSupportSocket';
import { buildColumns, getItemTicketRowId } from './columns';

/** The queue of broken, faulty and wrong item reports, newest activity first. */
export default function ItemIssuesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const columns = useMemo(() => buildColumns(t), [t]);

  const fetchRows = useCallback(
    async (q: TableQueryState) => {
      const { data } = await client.query<{ tickets: ItemTicketPage }>({
        query: ITEM_TICKETS,
        variables: supportListVars(q),
        fetchPolicy: 'network-only',
        errorPolicy: 'none',
      });
      return { rows: data?.tickets.items ?? [], total: data?.tickets.total ?? 0 };
    },
    [client]
  );

  useSupportSocket({
    onTicketNew: () => refetchRef.current?.(),
    onTicketUpdate: () => refetchRef.current?.(),
  });

  return (
    <Stack spacing={2}>
      <PageHeader title={t('support.ecommerce.issuesTitle')} subtitle={t('support.ecommerce.issuesSubtitle')} />
      <Alert severity="warning">{t('support.ecommerce.refundWarning')}</Alert>
      <DuncitTable<ItemTicketRow>
        ariaLabel={t('support.ecommerce.issuesTitle')}
        tableId="support-item-issues"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getItemTicketRowId}
        onRowClick={(row) => navigate(`/ecommerce/issues/${row.id}`)}
        emptyText={t('support.ecommerce.empty')}
        searchPlaceholder={t('support.ecommerce.searchPlaceholder')}
        defaultSort={{ field: 'last_message_at', dir: 'desc' }}
        refetchRef={refetchRef}
      />
    </Stack>
  );
}
