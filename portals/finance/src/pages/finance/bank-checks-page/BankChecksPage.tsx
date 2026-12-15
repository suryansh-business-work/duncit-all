import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { DuncitTable, EM_DASH, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { BANK_CHECKS_TABLE, type BankCheckRow } from './queries';
import { sourceOptions, statusLabel, statusOptions } from './options';

const getRowId = (row: BankCheckRow) => row.id;

/**
 * Finance › Bank Verification — every ₹1 check sent to a bank account or UPI ID:
 * a person's own verification and the payout account saved on a host, venue,
 * e-commerce brand or club admin. A row opens that check's details.
 *
 * Read-only: only the destination's last four characters are ever returned.
 */
export default function BankChecksPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const fetchRows = useApolloTableFetch<BankCheckRow>(client, BANK_CHECKS_TABLE, 'bankChecksTable', {}, []);

  const columns = useMemo<DuncitColumn<BankCheckRow>[]>(
    () => [
      { field: 'created_at', headerName: t('finance.bankChecks.colWhen'), width: 180, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
      {
        field: 'source',
        headerName: t('finance.bankChecks.colSource'),
        width: 170,
        type: 'enum',
        options: sourceOptions(t),
        valueGetter: (row) => t(`finance.bankChecks.source.${row.source}`),
      },
      { field: 'record_label', headerName: t('finance.bankChecks.colRecord'), flex: 1, minWidth: 190, type: 'text', valueGetter: (row) => row.record_label || row.user_name || EM_DASH },
      { field: 'account_holder_name', headerName: t('finance.bankChecks.colHolder'), flex: 1, minWidth: 180, type: 'text', valueGetter: (row) => row.account_holder_name || EM_DASH },
      { field: 'registered_name', headerName: t('finance.bankChecks.colRegisteredName'), flex: 1, minWidth: 180, type: 'text', sortable: false, filterable: false, valueGetter: (row) => row.registered_name || EM_DASH },
      { field: 'payout_method', headerName: t('finance.bankChecks.colMethod'), width: 120, type: 'text', valueGetter: (row) => row.payout_method || EM_DASH },
      { field: 'destination_last4', headerName: t('finance.bankChecks.colAccount'), width: 140, type: 'text', sortable: false, filterable: false, valueGetter: (row) => (row.destination_last4 ? `••••${row.destination_last4}` : EM_DASH) },
      {
        field: 'status',
        headerName: t('finance.bankChecks.colStatus'),
        width: 170,
        type: 'enum',
        options: statusOptions(t),
        valueGetter: (row) => statusLabel(t, row.status),
      },
    ],
    [t],
  );

  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3 }}>
        <FactCheckIcon color="primary" sx={{ fontSize: 28 }} />
        <Box>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
            {t('finance.bankChecks.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('finance.bankChecks.subtitle')}
          </Typography>
        </Box>
      </Stack>
      <DuncitTable<BankCheckRow>
        ariaLabel={t('finance.bankChecks.title')}
        tableId="finance-bank-checks"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => navigate(`/bank-verification/${row.id}`)}
        emptyText={t('finance.bankChecks.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('finance.bankChecks.search')}
      />
    </Box>
  );
}
