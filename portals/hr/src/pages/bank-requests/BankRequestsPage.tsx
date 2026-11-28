import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import BankRequestDialog from './BankRequestDialog';
import { getBankRequestColumns } from './bank-request-columns';
import { HR_BANK_CHANGE_REQUESTS_TABLE, type BankRequestRow } from './queries';

const getRowId = (row: BankRequestRow) => row.id;

/**
 * HR > Bank changes: salary-account changes employees asked for, newest
 * first. A row opens the change with its proof; HR approves against the proof
 * or declines with a reason.
 */
export default function BankRequestsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const updateRowRef = useRef<((row: BankRequestRow) => void) | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const fetchRows = useApolloTableFetch<BankRequestRow>(client, HR_BANK_CHANGE_REQUESTS_TABLE, 'hrBankChangeRequestsTable');
  const columns = useMemo(() => getBankRequestColumns(t), [t]);
  return (
    <Stack spacing={3}>
      <PageHeader title={t('hrOps.bank.title')} subtitle={t('hrOps.bank.subtitle')} />
      <SectionCard title={t('hrOps.bank.listTitle')}>
        <DuncitTable<BankRequestRow>
          ariaLabel={t('hrOps.bank.listTitle')}
          tableId="hr-bank-requests"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          onRowClick={(row) => setOpenId(row.id)}
          emptyText={t('hrOps.bank.empty')}
          defaultSort={{ field: 'created_at', dir: 'desc' }}
          searchPlaceholder={t('hrOps.bank.search')}
          updateRowRef={updateRowRef}
        />
      </SectionCard>
      <BankRequestDialog requestId={openId} onClose={() => setOpenId(null)} onChanged={(row) => updateRowRef.current?.(row)} />
    </Stack>
  );
}
