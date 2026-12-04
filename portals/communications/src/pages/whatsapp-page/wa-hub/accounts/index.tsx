import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { DuncitTable, clientTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { STATUS_LABEL, labelOf } from '../labels';
import { WA_ACCOUNTS, type Account } from '../queries';

const columns = (t: Translate): DuncitColumn<Account>[] => [
  { field: 'phone', headerName: t('marketing.waHub.col.number'), width: 180, type: 'text', valueGetter: (row) => (row.phone ? `+${row.phone}` : t('marketing.waHub.notLinked')) },
  { field: 'name', headerName: t('marketing.waHub.col.name'), flex: 1, minWidth: 160, type: 'text' },
  { field: 'status', headerName: t('marketing.waHub.col.status'), width: 160, type: 'text', valueGetter: (row) => labelOf(STATUS_LABEL, row.status, t) },
  { field: 'last_error', headerName: t('marketing.waHub.col.reason'), flex: 1, minWidth: 200, type: 'text' },
  { field: 'connected_at', headerName: t('marketing.waHub.col.when'), width: 180, type: 'date', valueGetter: (row) => (row.connected_at ? formatDateTime(row.connected_at) : '') },
];

const getRowId = (row: Account) => row.id;
const searchOf = (row: Account) => `${row.phone ?? ''} ${row.name ?? ''}`;

/** The Duncit numbers OpenWA sends from, and whether each can send now. Linking one is CRM's. */
export default function WaAccountsPanel() {
  const { t } = useTranslation();
  const { data, error, loading, refetch } = useQuery(WA_ACCOUNTS, { fetchPolicy: 'cache-and-network' });
  const cols = useMemo(() => columns(t), [t]);
  const rows = useMemo(() => data?.waAccounts ?? [], [data]);
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, cols), [rows, cols]);
  return (
    <SectionCard title={t('marketing.waHub.accountsTitle')}>
      <Stack spacing={2} data-testid="wa-hub-accounts">
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.waHub.accountsHint')}
        </Typography>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        <div>
          <DuncitButton variant="outlined" startIcon={<RefreshIcon />} disabled={loading} onClick={() => refetch({ refresh: true })}>
            {t('marketing.waHub.refresh')}
          </DuncitButton>
        </div>
        <DuncitTable<Account> key={rows.length} ariaLabel={t('marketing.waHub.accountsTitle')} tableId="wa-hub-accounts" columns={cols} fetchRows={fetchRows} getRowId={getRowId} emptyText={t('marketing.waHub.noAccount')} />
      </Stack>
    </SectionCard>
  );
}
