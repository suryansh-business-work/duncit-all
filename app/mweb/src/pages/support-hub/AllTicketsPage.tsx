import { useQuery } from '@apollo/client/react';
import { Alert, Box, CardActionArea, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import SupportShell from './SupportShell';
import { MY_UNIFIED_SUPPORT_TICKETS } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import EmptyState from '../../components/EmptyState';
import { formatDateTime } from '../../utils/dateFormat';
import { SUPPORT_SECTIONS } from './sections';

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

/** Each source's icon is its support tool's own. */
const SOURCE_SECTION: Record<UnifiedTicket['source'], string> = {
  TICKET: 'tickets',
  SOS: 'sos',
  CALLBACK: 'callback',
  CHAT: 'live',
};

const sourceIcon = (source: UnifiedTicket['source']) => {
  const section = SUPPORT_SECTIONS.find((entry) => entry.key === SOURCE_SECTION[source]);
  return section ? <section.Icon fontSize="small" /> : null;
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
      <EmptyState testId="all-tickets-empty" icon={<HistoryRoundedIcon />} title={t('mweb.supportHub.youHaveNotRaisedAnySupport')} />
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
                  py: 1.5,
                }}
              >
                <Box
                  aria-hidden
                  sx={{ width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', color: 'primary.main', bgcolor: 'action.hover', flexShrink: 0 }}
                >
                  {sourceIcon(row.source)}
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600 }} noWrap>
                    {row.title}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {row.ticket_no} · {formatDateTime(row.created_at)}
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                    <Chip size="small" label={SOURCE_LABEL[row.source]} sx={{ bgcolor: 'action.hover' }} />
                    <Chip size="small" label={row.status} sx={{ bgcolor: 'action.hover' }} />
                  </Stack>
                </Box>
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
