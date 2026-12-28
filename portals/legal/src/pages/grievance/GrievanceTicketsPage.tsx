import { useRef, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { useApolloTableFetch } from '@duncit/table';
import { useDateFormat } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { PageHeader } from '@duncit/ui';
import { GRIEVANCE_STATS, GRIEVANCE_TICKETS_TABLE, type GrievanceTicket } from '../../graphql/grievance';
import GrievanceTicketsTable from './GrievanceTicketsTable';
import GrievanceDetailDialog from './GrievanceDetailDialog';
import { useTranslation } from '@duncit/shell';

export default function GrievanceTicketsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  // Admin-configured format and time zone, so "Received" reads the same here
  // as it does everywhere else in the platform.
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });

  const fetchRows = useApolloTableFetch<GrievanceTicket>(
    client,
    GRIEVANCE_TICKETS_TABLE,
    'grievanceTicketsTable',
  );

  const stats = useQuery<{ grievanceStats: { overdue: number } }>(GRIEVANCE_STATS, {
    fetchPolicy: 'cache-and-network',
  });
  const overdue = stats.data?.grievanceStats.overdue ?? 0;

  const [open, setOpen] = useState<GrievanceTicket | null>(null);

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('legal.grievance.ticketsTitle')}
        subtitle={t('legal.grievance.ticketsSubtitle')}
      />

      {overdue > 0 && (
        <Alert severity="error">{t('legal.grievance.overdueAlert', { count: overdue })}</Alert>
      )}

      <GrievanceTicketsTable
        fetchRows={fetchRows}
        refetchRef={refetchRef}
        formatDateTime={formatDateTime}
        onOpen={setOpen}
      />

      {open && (
        <GrievanceDetailDialog
          ticket={open}
          formatDateTime={formatDateTime}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            notifySuccess(t('legal.grievance.updated'));
            refetchRef.current?.();
          }}
        />
      )}
    </Stack>
  );
}
