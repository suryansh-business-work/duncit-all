import { Accordion, AccordionDetails, AccordionSummary, Box, Chip, Stack, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { useDateFormat } from '@duncit/app-settings';

import type { StoreTicket, StoreTicketMessage, StoreTicketStatus } from '../../graphql/support';
import { useStoreT } from '../../i18n';
import { TicketReplyForm } from './ticket-reply';

const STATUS_KEYS: Record<StoreTicketStatus, string> = {
  OPEN: 'ecommStore.support.statusOpen',
  PENDING: 'ecommStore.support.statusPending',
  RESOLVED: 'ecommStore.support.statusResolved',
  CLOSED: 'ecommStore.support.statusClosed',
};

const STATUS_COLORS: Record<StoreTicketStatus, 'default' | 'info' | 'success' | 'warning'> = {
  OPEN: 'info',
  PENDING: 'warning',
  RESOLVED: 'success',
  CLOSED: 'default',
};

const AUTHOR_KEYS: Record<StoreTicketMessage['author'], string> = {
  SHOPPER: 'ecommStore.support.you',
  STAFF: 'ecommStore.support.team',
  SYSTEM: 'ecommStore.support.note',
};

interface TicketListProps {
  tickets: readonly StoreTicket[];
  /** A guest's key to the order these tickets are about. */
  orderKey?: string;
}

/** Support tickets, each opening to its conversation and a box to write back. */
export function TicketList({ tickets, orderKey }: Readonly<TicketListProps>) {
  const { t } = useStoreT();
  const { formatDateTime } = useDateFormat();
  return (
    <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {tickets.map((ticket) => (
        <Box component="li" key={ticket.id}>
          <Accordion variant="outlined" slotProps={{ transition: { unmountOnExit: true } }}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
              <Stack spacing={0.5} sx={{ width: '100%', pr: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 800, overflowWrap: 'anywhere' }}>{ticket.subject}</Typography>
                  <Chip size="small" color={STATUS_COLORS[ticket.status]} label={t(STATUS_KEYS[ticket.status])} />
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {[
                    ticket.ticket_no,
                    ticket.order_no && t('ecommStore.order.number', { vars: { orderNo: ticket.order_no } }),
                    formatDateTime(ticket.last_message_at),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
              </Stack>
            </AccordionSummary>
            <AccordionDetails>
              <Stack spacing={2}>
                <Stack component="ol" spacing={1} aria-label={t('ecommStore.support.conversation')} sx={{ listStyle: 'none', p: 0, m: 0 }}>
                  {ticket.messages.map((message) => (
                    <Box component="li" key={message.id} sx={{ p: 1.5, borderRadius: 1, bgcolor: message.author === 'SHOPPER' ? undefined : 'action.hover' }}>
                      <Typography variant="body2" color="text.secondary">
                        {[t(AUTHOR_KEYS[message.author]), formatDateTime(message.created_at)].join(' · ')}
                      </Typography>
                      <Typography sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{message.body}</Typography>
                    </Box>
                  ))}
                </Stack>
                {ticket.can_reply ? (
                  <TicketReplyForm ticketId={ticket.id} orderKey={orderKey} />
                ) : (
                  <Typography color="text.secondary">{t('ecommStore.support.closed')}</Typography>
                )}
              </Stack>
            </AccordionDetails>
          </Accordion>
        </Box>
      ))}
    </Stack>
  );
}
