import { useCallback, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Chip, Grid, Stack, Typography } from '@mui/material';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { SlackAlertRouteCard } from '@duncit/slack/mui';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import PlanRequestsTable from './PlanRequestsTable';
import { PLAN_REQUEST_STATUSES, planRequestStatusLabels } from './labels';
import { VENUE_PLAN_REQUEST_SUMMARY } from './queries';

type PlanRequestsTab = 'requests' | 'slack';
type Translate = ReturnType<typeof useTranslation>['t'];

const TABS_ID = 'venues-plan-requests-tab';

const planRequestTabs = (t: Translate): DuncitTabItem<PlanRequestsTab>[] => [
  { value: 'requests', label: t('venuePlanRequests.console.tabs.requests'), testId: 'venues-plan-requests-tab-requests' },
  // Which Slack channel hears about each new request; the server keeps the same who-may-change list.
  { value: 'slack', label: t('venuePlanRequests.console.tabs.slack'), testId: 'venues-plan-requests-tab-slack' },
];

/** The requests with their counts by status above them. */
function RequestsPanel() {
  const { t } = useTranslation();
  const refetchTable = useRef<(() => void) | null>(null);
  const summary = useQuery(VENUE_PLAN_REQUEST_SUMMARY, { fetchPolicy: 'cache-and-network' });
  const { refetch } = summary;
  const counts = summary.data?.venuePlanRequestSummary;
  const labels = planRequestStatusLabels(t);

  const refreshCounts = useCallback(() => {
    refetch().catch((err: unknown) => {
      logs.portal.venues.error('venuePlanRequests', 'summary', { msg: 'Plan request summary refetch failed', reason: parseApiError(err) });
    });
  }, [refetch]);

  const countOf = (status: string) => counts?.by_status.find((row) => row.status === status)?.count ?? 0;

  return (
    <Stack spacing={1.5}>
      <Grid container spacing={1} component="ul" aria-live="polite" sx={{ listStyle: 'none', p: 0, m: 0 }}>
        <Grid component="li">
          <Chip color="primary" label={`${t('venuePlanRequests.console.total')}: ${counts?.total ?? 0}`} />
        </Grid>
        {PLAN_REQUEST_STATUSES.map((status) => (
          <Grid key={status} component="li">
            <Chip variant="outlined" label={`${labels[status]}: ${countOf(status)}`} />
          </Grid>
        ))}
      </Grid>
      <PlanRequestsTable refetchRef={refetchTable} onChanged={refreshCounts} />
    </Stack>
  );
}

/**
 * Venues console → Plan requests: every venue that asked to buy a paid plan
 * with "Contact for purchase" on duncit.com, and the Slack channel that hears
 * about each new one. The tab is in the address (`?selectedtab=slack`).
 */
export default function PlanRequestsPage() {
  const { t } = useTranslation();
  const tabs = useTabParam<PlanRequestsTab>({ items: planRequestTabs(t), fallback: 'requests' });

  return (
    <Stack spacing={2}>
      <PageHeader title={t('venuePlanRequests.console.pageTitle')} subtitle={t('venuePlanRequests.console.pageSubtitle')} />
      <DuncitTabs {...tabs} idPrefix={TABS_ID} />
      <Box {...tabPanelProps(TABS_ID, tabs.value)}>
        {tabs.value === 'requests' ? (
          <RequestsPanel />
        ) : (
          <Stack spacing={2}>
            <Typography color="text.secondary">{t('venuePlanRequests.console.slackIntro')}</Typography>
            <SlackAlertRouteCard portal="VENUES" />
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
