import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import RunSteps from '../../../../scenarios/RunSteps';
import { RUN_STATUS_COLOR, RUN_STATUS_KEY } from '../../../../scenarios/labels';
import { CANCEL_EXECUTION, EXECUTION } from '../../../../scenarios/runQueries';
import { labelOf } from '../../../../shared/labels';
import { useSimulatorAction } from '../../../../shared/useSimulatorAction';
import { usePolling } from '../../../../studio/usePolling';

const percent = (done: number, total: number): number => (total > 0 ? Math.min(100, (done / total) * 100) : 0);

/** One run, followed until it is over. */
export default function RunProgress({ runId }: Readonly<{ runId: string }>) {
  const { t } = useTranslation();
  const result = useQuery(EXECUTION, { variables: { id: runId }, fetchPolicy: 'cache-and-network' });
  const [cancel] = useMutation(CANCEL_EXECUTION);
  const { busy, run: act } = useSimulatorAction('SimulatorScenarioRun');
  const run = result.data?.simulatorExecution;
  const running = run?.status === 'RUNNING';
  usePolling(result, running);

  return (
    <QueryGuard loading={result.loading && !run} error={run ? undefined : result.error}>
      {run && (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} role="status" sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle2" sx={{ flex: 1, minWidth: 0 }} noWrap>
              {run.scenario_name}
            </Typography>
            <StatusChip status={run.status} colorMap={RUN_STATUS_COLOR} label={labelOf(RUN_STATUS_KEY, run.status, t)} />
          </Stack>
          <LinearProgress variant="determinate" value={percent(run.done_steps, run.total_steps)} aria-label={t('simulator.scenario.progress')} />
          <Typography variant="caption">{t('simulator.scenario.steps', { vars: { done: String(run.done_steps), total: String(run.total_steps) } })}</Typography>
          {run.status === 'FAILED' && <Alert severity="error">{run.error_message || run.error_code}</Alert>}
          <RunSteps steps={run.steps} />
          {running && (
            <DuncitButton color="error" variant="outlined" loading={busy} onClick={() => act('cancel', () => cancel({ variables: { id: run.id } }), t('simulator.scenario.cancelAsked'))} sx={{ alignSelf: 'flex-start' }}>
              {t('simulator.scenario.cancel')}
            </DuncitButton>
          )}
        </Stack>
      )}
    </QueryGuard>
  );
}
