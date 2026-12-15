import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { formatDateTime } from '../../../lib/format';
import { kindLabel, latencySummary, levelLabel, levelTone, workflowSummary } from '../labels';
import { CRM_CALL_EVENTS, type CrmCallEvent } from '../queries';
import DrawerSection from './DrawerSection';

function EventItem({ event }: Readonly<{ event: CrmCallEvent }>) {
  const { t } = useTranslation();
  const tone = levelTone(event.level);
  const latency = latencySummary(t, event);
  const workflow = workflowSummary(t, event);
  return (
    <Box
      component="li"
      sx={{ borderLeft: 3, borderColor: tone === 'default' ? 'divider' : `${tone}.main`, pl: 1.5, py: 0.5 }}
    >
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip size="small" variant="outlined" label={kindLabel(t, event.kind)} />
        <Chip size="small" color={tone} label={levelLabel(t, event.level)} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {formatDateTime(event.created_at)}
        </Typography>
      </Stack>
      <Typography variant="body2" sx={{ mt: 0.5 }}>
        {event.message}
      </Typography>
      {workflow ? (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
          {workflow}
        </Typography>
      ) : null}
      {latency ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {latency}
        </Typography>
      ) : null}
      {event.data ? (
        <Box
          component="pre"
          sx={{ m: 0, mt: 0.5, p: 1, borderRadius: 1, bgcolor: 'action.hover', typography: 'caption', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
        >
          {event.data}
        </Box>
      ) : null}
    </Box>
  );
}

/** Everything that happened on one call, oldest first, with each AI turn's latency. */
export default function CallEventTimeline({ logId }: Readonly<{ logId: string }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery(CRM_CALL_EVENTS, { variables: { log_id: logId }, fetchPolicy: 'network-only' });
  const events = data?.crmCallEvents;

  let body: ReactNode = <LinearProgress aria-label={t('tech.calls.timeline')} />;
  if (events) {
    body =
      events.length > 0 ? (
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
          {events.map((event) => (
            <EventItem key={event.id} event={event} />
          ))}
        </Box>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('tech.calls.noEvents')}
        </Typography>
      );
  } else if (error) {
    body = <Alert severity="error">{parseApiError(error)}</Alert>;
  }

  return <DrawerSection title={t('tech.calls.timeline')}>{body}</DrawerSection>;
}
