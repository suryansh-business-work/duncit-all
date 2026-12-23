import { useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ENGAGEMENT_PARTNER_ISSUES, type IdVars, type IssuesData } from '../../../lib/queries';
import type { EngagementFormat } from '../../../lib/format';
import FeedList from './FeedList';

interface Props {
  partnerId: string;
  format: EngagementFormat;
}

/** What went wrong for the partner: app errors and warnings, support tickets and problem reports. */
export default function IssuesTab({ partnerId, format }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<IssuesData, IdVars>(ENGAGEMENT_PARTNER_ISSUES, { variables: { id: partnerId } });
  const result = data?.engagementPartnerIssues;
  const logs = result?.logs ?? [];
  const tickets = result?.tickets ?? [];
  const reports = result?.reports ?? [];
  const empty = t('engagement.detail.issues.empty');
  const none = t('engagement.none');

  return (
    <QueryGuard loading={loading && !result} error={error}>
      {() => (
        <Stack spacing={3}>
          <FeedList
            title={t('engagement.detail.issues.logs')}
            empty={empty}
            testId="partner-logs"
            items={logs.map((log) => ({
              id: log.id,
              primary: log.message,
              secondary: t('engagement.detail.issues.log', {
                vars: { date: format.dateTime(log.at), platform: log.platform || none, page: log.page || log.component || none },
              }),
              end: <Chip size="small" color={log.level === 'error' ? 'error' : 'warning'} label={log.level} />,
            }))}
          />
          <FeedList
            title={t('engagement.detail.issues.tickets')}
            empty={empty}
            testId="partner-tickets"
            items={tickets.map((ticket) => ({
              id: ticket.id,
              primary: ticket.subject,
              secondary: t('engagement.detail.issues.ticket', {
                vars: { date: format.dateTime(ticket.created_at), status: ticket.status, priority: ticket.priority },
              }),
            }))}
          />
          <FeedList
            title={t('engagement.detail.issues.reports')}
            empty={empty}
            testId="partner-reports"
            items={reports.map((report) => ({
              id: report.id,
              primary: report.message,
              secondary: t('engagement.detail.issues.report', {
                vars: { date: format.dateTime(report.created_at), impact: report.impact, status: report.status },
              }),
            }))}
          />
        </Stack>
      )}
    </QueryGuard>
  );
}
