import { useQuery } from '@apollo/client/react';
import { Alert, Box, CardActionArea, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import { formatDistanceToNowStrict } from 'date-fns';
import SupportShell from './SupportShell';
import { MY_UNIFIED_SUPPORT_TICKETS } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface UnifiedTicket {
  id: string;
  ticket_no: string;
  title: string;
  status: string;
  source: 'TICKET' | 'SOS' | 'CALLBACK' | 'CHAT';
  created_at: string;
}

const SOURCE_LABEL: Record<UnifiedTicket['source'], string> = {
  TICKET: 'Support Ticket',
  SOS: 'SOS',
  CALLBACK: 'Callback Request',
  CHAT: 'Chat with Us',
};

/** Where a row should take the user when tapped (only tickets + chat have pages). */
function targetFor(row: UnifiedTicket): string | null {
  if (row.source === 'TICKET') return `/tickets/${row.id}`;
  if (row.source === 'CHAT') return '/live-chat';
  return null;
}

/** One list of every support request the user has raised — current + historical
 * across SOS, callbacks, support tickets and chat, with prefixed ticket ids. */
export default function AllTicketsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, loading, error } = useQuery<{ myUnifiedSupportTickets: UnifiedTicket[] }>(
    MY_UNIFIED_SUPPORT_TICKETS,
    { fetchPolicy: 'cache-and-network' }
  );
  const rows = data?.myUnifiedSupportTickets ?? [];

  let body: React.ReactNode;
  if (loading && rows.length === 0) {
    body = (
      <Box data-testid="all-tickets-loading" sx={{ display: 'grid', placeItems: 'center', py: 5 }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={28} />
      </Box>
    );
  } else if (error) {
    body = <Alert data-testid="all-tickets-error" severity="error">{error.message}</Alert>;
  } else if (rows.length === 0) {
    body = (
      <Alert data-testid="all-tickets-empty" severity="info">
        {t('mweb.supportHub.youHaveNotRaisedAnySupport')}
      </Alert>
    );
  } else {
    body = (
      <Paper sx={{ ...SURFACE_SX, overflow: 'hidden', ...RISE_CHILDREN_SX }}>
        {rows.map((row, index) => {
          const target = targetFor(row);
          return (
            <CardActionArea
              key={`${row.source}-${row.id}`}
              data-testid={`all-ticket-${row.ticket_no}`}
              disabled={!target}
              onClick={() => target && navigate(target)}
              sx={{ borderTop: index === 0 ? 0 : 1, borderColor: 'divider', borderRadius: 0 }}
            >
              <Stack
                direction="row"
                spacing={1.5}
                sx={{
                  alignItems: 'center',
                  minWidth: 0,
                  px: 2,
                  py: 1.75,
                }}
              >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                      {row.ticket_no}
                    </Typography>
                    <Chip
                      size="small"
                      label={SOURCE_LABEL[row.source]}
                      sx={{ height: 22, fontSize: '0.6875rem', bgcolor: 'action.hover' }}
                    />
                  </Stack>
                  <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600, mt: 0.25 }} noWrap>
                    {row.title}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {formatDistanceToNowStrict(new Date(row.created_at))} ago
                  </Typography>
                </Box>
                <Chip size="small" label={row.status} sx={{ bgcolor: 'action.hover' }} />
              </Stack>
            </CardActionArea>
          );
        })}
      </Paper>
    );
  }

  return (
    <SupportShell title={t('mweb.common.allSupportTickets')} backTo="/support">
      {body}
    </SupportShell>
  );
}
