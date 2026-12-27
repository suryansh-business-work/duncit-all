import { Divider, List, ListItem, ListItemText, Typography } from '@mui/material';
import { useMutation } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { runAction } from '../../../lib/actions';
import type { Translate } from '../../../lib/translate';
import { ANSWER_TICKET, type StoreTicket, type StoreTicketMessage } from '../queries';
import TicketReplyForm from './ticket-reply';

/** Who said it: the shopper by name, the teammate by name, or a note the system carried over. */
function authorOf(message: StoreTicketMessage, shopper: string, t: Translate): string {
  if (message.author === 'SHOPPER') return shopper;
  if (message.author === 'STAFF') return message.staff_name || t('ecommPortal.support.team');
  return t('ecommPortal.support.systemNote');
}

/** The conversation, oldest first, and the box to answer it. */
export default function TicketThreadPanel({ ticket }: Readonly<{ ticket: StoreTicket }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [answer, { loading }] = useMutation(ANSWER_TICKET);
  const send = (message: string) =>
    runAction(() => answer({ variables: { id: ticket.id, message } }), t('ecommPortal.support.replySent'));
  return (
    <SectionCard title={ticket.subject}>
      <List disablePadding aria-label={t('ecommPortal.support.conversation')}>
        {ticket.messages.map((message) => (
          <ListItem
            key={message.id}
            divider
            sx={{ bgcolor: message.author === 'STAFF' ? 'action.hover' : undefined }}
          >
            <ListItemText
              primary={authorOf(message, ticket.name, t) + ' · ' + formatDateTime(message.created_at)}
              secondary={message.body}
              slotProps={{
                primary: { variant: 'subtitle2' },
                secondary: { variant: 'body2', sx: { color: 'text.primary', whiteSpace: 'pre-line', overflowWrap: 'anywhere' } },
              }}
            />
          </ListItem>
        ))}
      </List>
      <Divider sx={{ my: 2 }} />
      {ticket.can_reply ? (
        <TicketReplyForm busy={loading} email={ticket.email} onSubmit={send} />
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('ecommPortal.support.closedHint')}
        </Typography>
      )}
    </SectionCard>
  );
}
