import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Link, List, ListItem, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { TicketStatusChip } from '../../../components/chips';
import { STORE_TICKETS_FOR_ORDER } from '../../support/queries';

/** The support tickets naming this order, each opening its own page. */
export default function OrderTicketsCard({ orderId }: Readonly<{ orderId: string }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { data, loading, error } = useQuery(STORE_TICKETS_FOR_ORDER, { variables: { order_id: orderId }, fetchPolicy: 'cache-and-network' });
  const tickets = data?.storeSupportTicketsForOrder ?? [];
  return (
    <SectionCard title={t('ecommPortal.support.orderTickets')}>
      <QueryGuard loading={loading && !data} error={error}>
        {tickets.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('ecommPortal.support.noOrderTickets')}
          </Typography>
        )}
        <List dense disablePadding aria-label={t('ecommPortal.support.orderTickets')}>
          {tickets.map((ticket) => (
            <ListItem key={ticket.id} divider disableGutters>
              <Stack sx={{ width: '100%' }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Link component={RouterLink} to={`/support/${ticket.id}`} sx={{ fontWeight: 700 }}>
                    {ticket.ticket_no}
                  </Link>
                  <TicketStatusChip status={ticket.status} />
                  <Typography variant="caption" sx={{ color: 'text.secondary', ml: 'auto' }}>
                    {formatDate(ticket.created_at)}
                  </Typography>
                </Stack>
                <Typography variant="body2">{ticket.subject}</Typography>
              </Stack>
            </ListItem>
          ))}
        </List>
      </QueryGuard>
    </SectionCard>
  );
}
