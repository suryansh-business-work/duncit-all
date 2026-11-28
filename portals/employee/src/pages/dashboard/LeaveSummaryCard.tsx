import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import WorkIcon from '@mui/icons-material/Work';
import { useTranslation } from '@duncit/app-settings';
import { MY_LEAVE_OVERVIEW, type LeaveBalanceRow, type MyLeaveOverviewData } from '../leave';
import DashCard from './DashCard';

type PaidBalance = LeaveBalanceRow & { available: number };
const isPaid = (balance: LeaveBalanceRow): balance is PaidBalance => typeof balance.available === 'number';

/** What is left of each paid leave type this year, and — for a manager — the team requests waiting on me. */
export default function LeaveSummaryCard() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<MyLeaveOverviewData>(MY_LEAVE_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const overview = data?.myLeaveOverview ?? null;
  const paid = overview?.balances.filter(isPaid) ?? [];

  return (
    <DashCard
      title={t('employeeSelf.dashboard.leave.title')}
      icon={<WorkIcon color="primary" />}
      to="/leave"
      linkLabel={t('employeeSelf.dashboard.leave.open')}
      testId="dash-leave"
      loading={loading && !data}
      error={data ? undefined : error}
      empty={paid.length === 0}
      emptyText={t('employeeSelf.dashboard.leave.empty')}
    >
      <Stack spacing={1}>
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: '1fr auto', columnGap: 2, rowGap: 0.5 }}>
          {paid.map((balance) => (
            <Box key={balance.leave_type.id} sx={{ display: 'contents' }}>
              <Typography variant="body2" component="dt">
                {balance.leave_type.name}
              </Typography>
              <Typography variant="body2" component="dd" sx={{ m: 0, fontWeight: 'fontWeightMedium' }}>
                {t('employeeSelf.leave.balance.availableValue', { vars: { count: balance.available } })}
              </Typography>
            </Box>
          ))}
        </Box>
        {overview?.is_manager && overview.team_pending > 0 && (
          <Typography variant="body2" sx={{ fontWeight: 'fontWeightMedium' }} data-testid="dash-leave-team">
            {t('employeeSelf.dashboard.leave.teamPending', { vars: { count: overview.team_pending } })}
          </Typography>
        )}
      </Stack>
    </DashCard>
  );
}
