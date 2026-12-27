import { useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Grid, Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { BackHeader, QueryGuard } from '@duncit/ui';
import { TicketStatusChip } from '../../../components/chips';
import { STORE_TICKET } from '../queries';
import TicketStatusPanel from './TicketStatusPanel';
import TicketSummaryPanel from './TicketSummaryPanel';
import TicketThreadPanel from './TicketThreadPanel';

/** One pet-store ticket (`/support/:id`): the conversation, and who and what it is about. */
export default function TicketDetailPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { id = '' } = useParams<{ id: string }>();
  const { data, loading, error } = useQuery(STORE_TICKET, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const ticket = data?.storeSupportTicket;
  return (
    <Stack spacing={3}>
      <BackHeader
        title={ticket?.ticket_no ?? t('ecommPortal.support.ticket')}
        eyebrow={ticket ? t('ecommPortal.support.raisedOn', { vars: { date: formatDateTime(ticket.created_at) } }) : undefined}
        backTo="/support"
        backAriaLabel={t('ecommPortal.common.backTo', { vars: { name: t('ecommPortal.nav.storeTickets') } })}
        actions={ticket ? <TicketStatusChip status={ticket.status} /> : undefined}
      />
      <QueryGuard loading={loading && !ticket} error={error}>
        {() =>
          ticket && (
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, md: 8 }}>
                <TicketThreadPanel ticket={ticket} />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Stack spacing={3}>
                  <TicketStatusPanel ticket={ticket} />
                  <TicketSummaryPanel ticket={ticket} />
                </Stack>
              </Grid>
            </Grid>
          )
        }
      </QueryGuard>
    </Stack>
  );
}
