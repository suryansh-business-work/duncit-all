import { useRef, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard, SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { HR_PAYROLL_RUN_STATUS_COLORS, HR_PAYROLL_RUN_STATUS_KEYS, canEditHrPayrollRun, formatMonthKey } from '@duncit/utils';
import LineDrawer from '../line/LineDrawer';
import { HR_PAYROLL_RUN, type PayrollLineRow, type PayrollRunDetail } from '../queries';
import PayrollLinesTable from './PayrollLinesTable';
import RunActions from './RunActions';
import RunHistory from './RunHistory';
import RunNotices from './RunNotices';
import RunSummaryCard from './RunSummaryCard';
import { useRunActions } from './useRunActions';

/** The loaded run: header and actions, notices, summary, salaries, history, and the open salary's drawer. */
function RunView({ run }: Readonly<{ run: PayrollRunDetail }>) {
  const { t, locale } = useTranslation();
  const refetchRef = useRef<(() => void) | null>(null);
  const updateRowRef = useRef<((row: PayrollLineRow) => void) | null>(null);
  const [openLineId, setOpenLineId] = useState<string | null>(null);
  const actions = useRunActions(run, () => refetchRef.current?.());
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { md: 'center' } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h5" component="h1">
            {t('hrOps.payroll.run.title', { vars: { month: formatMonthKey(run.month, locale) } })}
          </Typography>
          <StatusChip status={run.status} colorMap={HR_PAYROLL_RUN_STATUS_COLORS} label={t(HR_PAYROLL_RUN_STATUS_KEYS[run.status])} data-testid="hr-run-status" />
        </Stack>
        <RunActions run={run} actions={actions} />
      </Stack>
      <RunNotices run={run} />
      <RunSummaryCard run={run} />
      <SectionCard title={t('hrOps.payroll.linesTitle')} subtitle={t('hrOps.payroll.linesHint')}>
        <PayrollLinesTable runId={run.id} onOpen={(line) => setOpenLineId(line.id)} refetchRef={refetchRef} updateRowRef={updateRowRef} />
      </SectionCard>
      <RunHistory runId={run.id} />
      <LineDrawer
        lineId={openLineId}
        month={run.month}
        editable={canEditHrPayrollRun(run.status)}
        onClose={() => setOpenLineId(null)}
        onLineChanged={(line) => updateRowRef.current?.(line)}
      />
    </Stack>
  );
}

/** HR > Payroll > one month's run (notifications link here). */
export default function PayrollRunPage() {
  const { t } = useTranslation();
  const { runId = '' } = useParams();
  const { data, loading, error } = useQuery(HR_PAYROLL_RUN, { variables: { id: runId }, fetchPolicy: 'cache-and-network' });
  const run = data?.hrPayrollRun ?? null;
  return (
    <Stack spacing={3}>
      <Box>
        <DuncitButton component={RouterLink} to="/payroll" startIcon={<ArrowBackIcon />} data-testid="hr-run-back">
          {t('hrOps.payroll.run.back')}
        </DuncitButton>
      </Box>
      <QueryGuard loading={loading && !run} error={run ? undefined : error} errorText={t('hrOps.payroll.run.loadFailed')}>
        {run && <RunView run={run} />}
      </QueryGuard>
    </Stack>
  );
}
