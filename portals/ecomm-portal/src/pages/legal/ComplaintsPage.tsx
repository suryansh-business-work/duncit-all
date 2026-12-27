import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import type { ComplaintAnswerValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { PageHeader, StatusChip } from '@duncit/ui';
import { isGrievanceOverdue } from '@duncit/utils';
import CodeWithDate from '../../components/CodeWithDate';
import StoreTable from '../../components/StoreTable';
import { useTableRefresh } from '../../components/useTableActions';
import { codeLabel, codeOptions } from '../../lib/status';
import ComplaintAnswerForm from './complaint-answer';
import { COMPLAINT_CATEGORY_KEYS, COMPLAINT_STATUS_COLORS, COMPLAINT_STATUS_KEYS } from './complaints';
import { ANSWER_COMPLAINT, STORE_COMPLAINT_STATS, STORE_COMPLAINTS_TABLE, type StoreComplaint, type StoreComplaintStats } from './queries';

const renderNumber = (row: StoreComplaint) => <CodeWithDate code={row.grievance_no} at={row.created_at} />;

/** Complaints and disputes raised on the pet store, each with the date it must be decided by. */
export default function ComplaintsPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { refetchRef, run } = useTableRefresh();
  const [open, setOpen] = useState<StoreComplaint | null>(null);
  const stats = useQuery<StoreComplaintStats>(STORE_COMPLAINT_STATS, { fetchPolicy: 'cache-and-network' });
  const [answer, answerState] = useMutation(ANSWER_COMPLAINT, { refetchQueries: ['StoreGrievanceStats'] });
  const overdue = stats.data?.storeGrievanceStats.overdue ?? 0;

  const save = async (complaint: StoreComplaint, input: ComplaintAnswerValues) => {
    const saved = await run(() => answer({ variables: { id: complaint.id, input } }), t('ecommPortal.common.saved'));
    if (saved) setOpen(null);
  };

  const columns = useMemo<DuncitColumn<StoreComplaint>[]>(() => {
    const renderStatus = (row: StoreComplaint) => (
      <StatusChip status={row.status} label={codeLabel(COMPLAINT_STATUS_KEYS, row.status, t)} colorMap={COMPLAINT_STATUS_COLORS} />
    );
    // Late is said in words as well as colour.
    const renderDue = (row: StoreComplaint) => {
      const late = isGrievanceOverdue(row);
      const day = formatDate(new Date(row.redress_due_at));
      return (
        <Typography variant="body2" component="span" sx={{ color: late ? 'error.main' : 'inherit' }}>
          {late ? t('ecommPortal.complaints.overdueOn', { vars: { date: day } }) : day}
        </Typography>
      );
    };
    return [
      { field: 'grievance_no', headerName: t('ecommPortal.complaints.number'), type: 'text', width: 170, cellRenderer: renderNumber, valueGetter: (row) => row.grievance_no },
      { field: 'subject', headerName: t('ecommPortal.complaints.subject'), type: 'text', minWidth: 220, flex: 1 },
      {
        field: 'category',
        headerName: t('ecommPortal.complaints.about'),
        type: 'enum',
        options: codeOptions(COMPLAINT_CATEGORY_KEYS, t),
        width: 180,
        valueGetter: (row) => codeLabel(COMPLAINT_CATEGORY_KEYS, row.category, t),
      },
      { field: 'order_no', headerName: t('shell.common.order'), type: 'text', width: 170, valueGetter: (row) => row.order_no || EM_DASH },
      { field: 'name', headerName: t('ecommPortal.common.buyer'), type: 'text', minWidth: 160 },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        type: 'enum',
        options: codeOptions(COMPLAINT_STATUS_KEYS, t),
        width: 140,
        cellRenderer: renderStatus,
        valueGetter: (row) => codeLabel(COMPLAINT_STATUS_KEYS, row.status, t),
      },
      { field: 'redress_due_at', headerName: t('ecommPortal.complaints.decideBy'), type: 'text', width: 190, sortable: false, filterable: false, cellRenderer: renderDue },
      dateColumn<StoreComplaint>({ headerName: t('ecommPortal.complaints.received'), width: 150 }),
    ];
  }, [formatDate, t]);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('ecommPortal.nav.complaints')} subtitle={t('ecommPortal.complaints.subtitle')} />
      {overdue > 0 && <Alert severity="error">{t('ecommPortal.complaints.overdueAlert', { count: overdue })}</Alert>}
      <StoreTable<StoreComplaint>
        tableId="ecomm-complaints"
        query={STORE_COMPLAINTS_TABLE}
        resultKey="storeGrievancesTable"
        columns={columns}
        ariaLabel={t('ecommPortal.nav.complaints')}
        emptyText={t('ecommPortal.complaints.empty')}
        searchPlaceholder={t('ecommPortal.complaints.search')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        onRowClick={setOpen}
        refetchRef={refetchRef}
      />
      {open && (
        <ComplaintAnswerForm complaint={open} busy={answerState.loading} onClose={() => setOpen(null)} onSubmit={(values) => save(open, values)} />
      )}
    </Stack>
  );
}
