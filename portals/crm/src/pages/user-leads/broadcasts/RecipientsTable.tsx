import { useCallback, useMemo, type MutableRefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { dateColumn, DuncitTable, EM_DASH, type DuncitColumn, type TableQueryState } from '@duncit/table';
import { useTranslation, type Translate } from '@duncit/shell';
import { waRecipientStatusView } from '@duncit/utils';
import CodeChip from '../../../components/wa-shared/CodeChip';
import { reasonText } from '../../../components/wa-shared/reasonText';
import { waTableInput } from '../../../components/wa-shared/useWaTableFetch';
import { WA_BROADCAST_RECIPIENTS, type RecipientRow } from '../waLeads.gql';

const STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;
const getRowId = (row: RecipientRow) => row.id;
const LATEST_FIRST = { field: 'sent_at', dir: 'desc' } as const;
const renderStatus = (row: RecipientRow) => <CodeChip view={waRecipientStatusView(row.status)} />;

export function buildRecipientColumns(t: Translate): DuncitColumn<RecipientRow>[] {
  return [
    { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.name || EM_DASH },
    { field: 'phone', headerName: t('shell.common.phone'), type: 'text', width: 160, valueGetter: (row) => `+${row.phone}` },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      type: 'enum',
      options: STATUSES.map((value) => ({ value, label: t(waRecipientStatusView(value).labelKey) })),
      width: 130,
      cellRenderer: renderStatus,
      valueGetter: (row) => t(waRecipientStatusView(row.status).labelKey),
    },
    {
      field: 'reason',
      headerName: t('crmWaLeads.broadcast.reason'),
      type: 'text',
      sortable: false,
      // The server keeps codes; a typed sentence would never match one.
      filterable: false,
      flex: 1,
      minWidth: 220,
      valueGetter: (row) => (row.reason ? reasonText(t, row.reason) : EM_DASH),
    },
    dateColumn<RecipientRow>({ field: 'sent_at', headerName: t('crmWaLeads.broadcast.sentAt'), hide: false }),
    dateColumn<RecipientRow>({ field: 'replied_at', headerName: t('crmWaLeads.broadcast.repliedAt'), hide: false }),
  ];
}

interface Props {
  broadcastId: string;
  refetchRef: MutableRefObject<(() => void) | null>;
}

/** Everyone a bulk send covers: who got it, who was left out and why, who replied. A row opens the lead. */
export default function RecipientsTable({ broadcastId, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const columns = useMemo(() => buildRecipientColumns(t), [t]);
  const fetchRows = useCallback(
    async (q: TableQueryState) => {
      const { data } = await client.query<{ waBroadcastRecipients: { items: RecipientRow[]; total: number } }>({
        query: WA_BROADCAST_RECIPIENTS,
        variables: { id: broadcastId, input: waTableInput(q) },
        fetchPolicy: 'network-only',
      });
      const page = data?.waBroadcastRecipients;
      return { rows: page?.items ?? [], total: page?.total ?? 0 };
    },
    [client, broadcastId],
  );

  return (
    <DuncitTable<RecipientRow>
      ariaLabel={t('crmWaLeads.broadcast.recipients')}
      tableId="crm-wa-recipients"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={(row) => navigate(`/user-leads/${row.lead_id}`)}
      refetchRef={refetchRef}
      emptyText={t('crmWaLeads.broadcast.noRecipients')}
      searchPlaceholder={t('crmWaLeads.broadcast.searchRecipients')}
      defaultSort={LATEST_FIRST}
    />
  );
}
