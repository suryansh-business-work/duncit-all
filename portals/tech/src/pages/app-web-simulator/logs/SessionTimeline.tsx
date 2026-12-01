import { useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { QueryGuard, SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { joinParts, timeOf } from '../../security/labels';
import { RESULT_COLOR, RESULT_KEY, labelOf } from '../shared/labels';
import { LOG_KEY } from './labels';
import { SESSION_TIMELINE, type TimelineEvent } from './queries';

function TimelineItem({ event, current }: Readonly<{ event: TimelineEvent; current: boolean }>) {
  const { t } = useTranslation();
  return (
    <ListItem
      disableGutters
      aria-current={current ? 'true' : undefined}
      sx={{ gap: 1, alignItems: 'flex-start', px: 1, borderRadius: 1, bgcolor: current ? 'action.selected' : undefined }}
      secondaryAction={<StatusChip status={event.result} colorMap={RESULT_COLOR} label={labelOf(RESULT_KEY, event.result, t)} />}
    >
      <ListItemText
        primary={joinParts([labelOf(LOG_KEY, event.category, t), event.type], ' · ')}
        secondary={joinParts([timeOf(event.at), event.message], ' · ')}
        sx={{ wordBreak: 'break-word', pr: 6 }}
      />
    </ListItem>
  );
}

interface Props {
  sessionId: string;
  /** The line the drawer is about, marked among the others. */
  eventId: string;
}

/** Everything else that happened in the same session, in order. */
export default function SessionTimeline({ sessionId, eventId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(SESSION_TIMELINE, { variables: { session_id: sessionId }, fetchPolicy: 'network-only' });
  const events = data?.simulatorSessionTimeline;
  const title = t('simulatorAdmin.logs.timeline');
  return (
    <SectionCard title={title}>
      <QueryGuard loading={loading && !events} error={error} errorText={error && parseApiError(error)}>
        {events?.length === 0 && <Typography variant="body2">{t('simulatorAdmin.logs.timelineEmpty')}</Typography>}
        <List dense disablePadding component="ol" aria-label={title}>
          {events?.map((event) => (
            <TimelineItem key={event.id} event={event} current={event.id === eventId} />
          ))}
        </List>
      </QueryGuard>
    </SectionCard>
  );
}
