import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import NoHrRecord from '../../components/NoHrRecord';
import MyLeaveView from './MyLeaveView';
import TeamLeaveView from './TeamLeaveView';
import { MY_LEAVE_OVERVIEW, type LeaveOverviewRecord, type MyLeaveOverviewData } from './queries';
import { useLeaveTabs } from './useLeaveTabs';

const TABS_ID = 'employee-leave';

function LeaveTabs({ overview }: Readonly<{ overview: LeaveOverviewRecord }>) {
  const tabs = useLeaveTabs(overview.is_manager, overview.team_pending);
  const view = tabs.value === 'team' ? <TeamLeaveView /> : <MyLeaveView overview={overview} />;
  // Someone with no reports has one view and no strip, so nothing names a tab panel.
  if (!overview.is_manager) return view;
  return (
    <Stack spacing={2}>
      <DuncitTabs {...tabs} idPrefix={TABS_ID} />
      <Box {...tabPanelProps(TABS_ID, tabs.value)}>{view}</Box>
    </Stack>
  );
}

/** Employee > My Leave: my balances and requests, and — for a manager — my team's requests (/leave/team). */
export default function LeavePage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<MyLeaveOverviewData>(MY_LEAVE_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const overview = data?.myLeaveOverview ?? null;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('employeeSelf.leave.title')} subtitle={t('employeeSelf.leave.subtitle')} />
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('employeeSelf.leave.toast.loadFailed')}>
        {data && !overview && <NoHrRecord body={t('employeeSelf.leave.noRecord')} testId="leave-no-record" />}
        {overview && <LeaveTabs overview={overview} />}
      </QueryGuard>
    </Stack>
  );
}
