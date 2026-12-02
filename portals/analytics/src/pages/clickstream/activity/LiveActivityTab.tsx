import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import EventTimeline from '../../product/EventTimeline';
import { asCount, errorCode } from '../common/format';
import QueryState from '../common/QueryState';
import { toTimelineItem } from './event-columns';
import { CLICKSTREAM_LIVE } from './queries';
import { run } from '../common/run';

/** How often the stream asks again. */
export const LIVE_POLL_MS = 10_000;

interface Props {
  filter: ClickstreamFilterInput;
  pollMs?: number;
}

/**
 * The newest events of the last few minutes, read again every ten seconds.
 * While the Live Activity switch is off it says so once and stops asking.
 */
export default function LiveActivityTab({ filter, pollMs = LIVE_POLL_MS }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch, stopPolling } = useQuery(CLICKSTREAM_LIVE, {
    variables: { minutes: 5, limit: 50, filter },
    pollInterval: pollMs,
    notifyOnNetworkStatusChange: false,
  });
  const disabled = errorCode(error) === 'FEATURE_DISABLED';
  useEffect(() => {
    if (disabled) stopPolling();
  }, [disabled, stopPolling]);
  const live = data?.getClickstreamLiveActivity;
  return (
    <QueryState loading={loading && !live} error={error} onRetry={() => run(refetch(), 'LiveActivityTab')} testId="clickstream-live">
      {live && (
        <Stack spacing={1.5} data-testid="clickstream-live">
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip color="success" label={t('analytics.clickstream.live.activeSessions', { vars: { count: asCount(live.active_sessions) } })} />
            <Typography variant="body2" color="text.secondary">
              {t('analytics.clickstream.live.since', { vars: { time: formatTime(live.since) } })}
            </Typography>
          </Stack>
          <EventTimeline items={live.events.map(toTimelineItem)} testId="clickstream-live-events" />
        </Stack>
      )}
    </QueryState>
  );
}
