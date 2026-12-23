import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ENGAGEMENT_PARTNER_ACTIVITY, type ActivityData, type IdVars } from '../../../lib/queries';
import type { EngagementFormat } from '../../../lib/format';
import CountBars from '../../../components/charts/CountBars';
import FeedList from './FeedList';

interface Props {
  partnerId: string;
  format: EngagementFormat;
}

/** The partner's clickstream: events per day, the screens they use, their sessions and latest events. */
export default function ActivityTab({ partnerId, format }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<ActivityData, IdVars>(ENGAGEMENT_PARTNER_ACTIVITY, { variables: { id: partnerId } });
  const result = data?.engagementPartnerActivity;
  const days = useMemo(() => result?.days ?? [], [result]);
  const screens = result?.top_screens ?? [];
  const sessions = result?.sessions ?? [];
  const events = result?.events ?? [];
  const series = useMemo(() => [{ label: t('engagement.detail.activity.events'), data: days.map((day) => day.events) }], [days, t]);
  const none = t('engagement.none');

  return (
    <QueryGuard loading={loading && !result} error={error}>
      {() => (
        <Stack spacing={3}>
          <CountBars labels={days.map((day) => format.date(day.date))} series={series} ariaLabel={t('engagement.detail.activity.chartLabel')} />
          <FeedList
            title={t('engagement.detail.activity.topScreens')}
            empty={t('engagement.detail.activity.empty')}
            testId="partner-screens"
            items={screens.map((screen) => ({
              id: screen.screen,
              primary: screen.screen,
              secondary: t('engagement.detail.activity.views', { vars: { count: format.count(screen.views) } }),
            }))}
          />
          <FeedList
            title={t('engagement.detail.activity.sessions')}
            empty={t('engagement.detail.activity.empty')}
            testId="partner-sessions"
            items={sessions.map((session) => ({
              id: session.id,
              primary: t('engagement.detail.activity.session', {
                vars: {
                  date: format.dateTime(session.started_at),
                  platform: session.platform || none,
                  events: format.count(session.events),
                  clicks: format.count(session.clicks),
                  errors: format.count(session.errors),
                },
              }),
            }))}
          />
          <FeedList
            title={t('engagement.detail.activity.latest')}
            empty={t('engagement.detail.activity.empty')}
            testId="partner-events"
            items={events.map((event) => ({
              id: event.id,
              primary: event.name || t('engagement.detail.activity.unnamed'),
              secondary: t('engagement.detail.activity.event', {
                vars: { date: format.dateTime(event.at), platform: event.platform || none, screen: event.screen || none },
              }),
            }))}
          />
        </Stack>
      )}
    </QueryGuard>
  );
}
