import { useQuery } from '@apollo/client/react';
import { Link } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ENGAGEMENT_PARTNER_CALLS, type CallsData, type IdVars } from '../../../lib/queries';
import type { EngagementFormat } from '../../../lib/format';
import { OUTCOME_LABEL } from '../../../lib/labels';
import FeedList from './FeedList';

interface Props {
  partnerId: string;
  format: EngagementFormat;
}

/** Every call and email logged with the partner, newest first, with who logged it and how it went. */
export default function CallsTab({ partnerId, format }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<CallsData, IdVars>(ENGAGEMENT_PARTNER_CALLS, { variables: { id: partnerId } });
  const calls = data?.engagementPartnerCalls;
  const list = calls ?? [];
  /** A logged outcome reads in words; a recorded call's own status is shown as it is. */
  const statusText = (status: string) => (status in OUTCOME_LABEL ? t(OUTCOME_LABEL[status as keyof typeof OUTCOME_LABEL]) : status);

  return (
    <QueryGuard loading={loading && !calls} error={error}>
      {() => (
        <FeedList
          title={t('engagement.detail.tabs.calls')}
          empty={t('engagement.detail.calls.empty')}
          testId="partner-calls"
          items={list.map((call) => ({
            id: call.id,
            primary: [statusText(call.status), call.duration_seconds > 0 && t('engagement.detail.calls.minutes', { vars: { count: Math.round(call.duration_seconds / 60) } }), call.notes]
              .filter(Boolean)
              .join(' · '),
            secondary: t('engagement.detail.calls.line', { vars: { date: format.dateTime(call.created_at), by: call.by } }),
            end: call.recording_url ? (
              <Link href={call.recording_url} target="_blank" rel="noopener noreferrer">
                {t('engagement.detail.calls.recording')}
              </Link>
            ) : undefined,
          }))}
        />
      )}
    </QueryGuard>
  );
}
