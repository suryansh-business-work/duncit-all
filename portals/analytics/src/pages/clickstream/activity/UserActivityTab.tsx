import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { EM_DASH } from '@duncit/table';
import { DistributionCard } from '@duncit/ui';
import EventTimeline from '../../product/EventTimeline';
import { asCount } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import PersonGate, { type PersonRead } from '../common/PersonGate';
import QueryState from '../common/QueryState';
import { toTimelineItem } from './event-columns';
import { CLICKSTREAM_USER_ACTIVITY } from './queries';

function Activity({ read, filter }: Readonly<{ read: PersonRead; filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error } = useQuery(CLICKSTREAM_USER_ACTIVITY, {
    variables: { user_id: read.userId, reason: read.reason, filter, limit: 200 },
  });
  const activity = data?.getClickstreamUserActivity;
  return (
    <QueryState loading={loading && !activity} error={error} testId="clickstream-user-activity">
      {activity && (
        <Stack spacing={2} data-testid="clickstream-user-activity">
          <KpiGrid
            testId="clickstream-user-kpis"
            tiles={[
              { id: 'events', label: t('analytics.clickstream.kpi.events'), value: asCount(activity.total_events) },
              { id: 'sessions', label: t('analytics.clickstream.kpi.sessions'), value: asCount(activity.sessions) },
              { id: 'first', label: t('analytics.clickstream.kpi.firstSeen'), value: activity.first_at ? formatDateTime(activity.first_at) : EM_DASH },
              { id: 'last', label: t('analytics.clickstream.kpi.lastSeen'), value: activity.last_at ? formatDateTime(activity.last_at) : EM_DASH },
            ]}
          />
          <DistributionCard title={t('analytics.clickstream.activity.byEvent')} buckets={activity.by_event} emptyText={t('analytics.clickstream.state.empty')} />
          <EventTimeline items={activity.events.map(toTimelineItem)} testId="clickstream-user-events" />
        </Stack>
      )}
    </QueryState>
  );
}

/** What one person did in the period — after saying why you are looking. */
export default function UserActivityTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  return (
    <PersonGate intro={t('analytics.clickstream.activity.userIntro')}>
      {(read) => <Activity key={`${read.userId}:${read.reason}`} read={read} filter={filter} />}
    </PersonGate>
  );
}
