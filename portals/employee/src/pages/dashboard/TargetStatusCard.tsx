import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import FlagIcon from '@mui/icons-material/Flag';
import type { QueryMyEmployeeTargetsTableArgs } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { StatusChip } from '@duncit/ui';
import { EMPLOYEE_TARGET_STATUS_COLORS, EMPLOYEE_TARGET_STATUS_KEYS, formatMonthKey, monthKeyOf, type EmployeeTargetRecord } from '@duncit/utils';
import { MY_EMPLOYEE_TARGETS_TABLE } from '../targets/queries';
import DashCard from './DashCard';

type TargetsPage = { myEmployeeTargetsTable: { total: number; rows: EmployeeTargetRecord[] } };

/** This month's target and where its report stands, from the same query as My Targets (one row, this month only). */
export default function TargetStatusCard() {
  const { t, locale } = useTranslation();
  const month = monthKeyOf(new Date());
  const { data, loading, error } = useQuery<TargetsPage, QueryMyEmployeeTargetsTableArgs>(MY_EMPLOYEE_TARGETS_TABLE, {
    variables: { query: { page: 1, page_size: 1, filters: [{ field: 'month', op: 'eq', value: month }] } },
    fetchPolicy: 'cache-and-network',
  });
  const target = data?.myEmployeeTargetsTable.rows[0] ?? null;
  const monthName = formatMonthKey(month, locale);

  return (
    <DashCard
      title={t('employeeSelf.dashboard.target.title')}
      icon={<FlagIcon color="primary" />}
      to={target ? `/targets/${target.id}` : '/targets'}
      linkLabel={t('employeeSelf.dashboard.target.open')}
      testId="dash-target"
      loading={loading && !data}
      error={data ? undefined : error}
      empty={!target}
      emptyText={t('employeeSelf.dashboard.target.empty', { vars: { month: monthName } })}
    >
      {target && (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="subtitle1" component="p" sx={{ fontWeight: 'fontWeightBold' }}>
              {monthName}
            </Typography>
            <StatusChip status={target.status} colorMap={EMPLOYEE_TARGET_STATUS_COLORS} label={t(EMPLOYEE_TARGET_STATUS_KEYS[target.status])} />
          </Stack>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {target.submission
              ? t('employeeSelf.dashboard.target.reported', { vars: { percent: target.submission.completion_percent } })
              : t('employeeSelf.dashboard.target.goals', { vars: { count: target.goal_count } })}
          </Typography>
        </Stack>
      )}
    </DashCard>
  );
}
