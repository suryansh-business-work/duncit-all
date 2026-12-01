import { Link as RouterLink } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import StopIcon from '@mui/icons-material/Stop';
import { DuncitButton } from '@duncit/buttons';
import { DetailsDrawer, QueryGuard, StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import Facts from '../../security/Facts';
import { useSimulatorAccess } from '../shared/access';
import { ACTOR_KEY, labelOf } from '../shared/labels';
import { SIMULATOR_PATHS, sessionPath } from '../shared/paths';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { usePolling } from '../studio/usePolling';
import { RUN_STATUS_COLOR, RUN_STATUS_KEY } from './labels';
import RunSteps from './RunSteps';
import { CANCEL_EXECUTION, EXECUTION, type RunDetail } from './runQueries';

function RunProgress({ run }: Readonly<{ run: RunDetail }>) {
  const { t } = useTranslation();
  const percent = Math.round((run.done_steps / Math.max(1, run.total_steps)) * 100);
  return (
    <Stack spacing={1} role="status">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <StatusChip status={run.status} colorMap={RUN_STATUS_COLOR} label={labelOf(RUN_STATUS_KEY, run.status, t)} />
        <Typography variant="body2">
          {t('simulatorStudio.runs.stepsOf', { vars: { done: run.done_steps, total: run.total_steps } })}
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={percent} aria-label={t('simulatorStudio.runs.progress')} />
    </Stack>
  );
}

function RunLinks({ run }: Readonly<{ run: RunDetail }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1}>
      <DuncitButton size="small" component={RouterLink} to={sessionPath(run.session_id)}>
        {t('simulatorStudio.runs.openSession')}
      </DuncitButton>
      {run.recording_id && (
        <DuncitButton size="small" component={RouterLink} to={`${SIMULATOR_PATHS.recordings}?recording=${run.recording_id}`}>
          {t('simulatorStudio.runs.openRecording')}
        </DuncitButton>
      )}
    </Stack>
  );
}

function RunBody({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const query = useQuery(EXECUTION, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const { busy, run: act } = useSimulatorAction('SimulatorRunDrawer');
  const [cancel] = useMutation(CANCEL_EXECUTION);
  const run = query.data?.simulatorExecution;
  const running = run?.status === 'RUNNING';
  usePolling(query, running);
  const stop = async () => {
    const result = await act('cancel', () => cancel({ variables: { id } }), t('simulatorStudio.runs.cancelAsked'));
    if (result) await query.refetch();
  };

  return (
    <QueryGuard loading={query.loading && !run} error={query.error} notFound={!run}>
      {run && (
        <Stack spacing={2}>
          <RunProgress run={run} />
          {running && can('simulator.automation.execute') && (
            <DuncitButton variant="outlined" color="error" startIcon={<StopIcon />} loading={busy} onClick={stop} sx={{ alignSelf: 'flex-start' }}>
              {t('simulatorStudio.runs.cancel')}
            </DuncitButton>
          )}
          {run.error_code && (
            <Alert severity="error">
              {run.error_code}: {run.error_message}
            </Alert>
          )}
          <Facts
            items={[
              { label: t('simulatorStudio.runs.scenario'), value: run.scenario_name },
              { label: t('simulatorStudio.scenarios.version'), value: run.version },
              { label: t('simulatorStudio.runs.startedBy'), value: labelOf(ACTOR_KEY, run.started_by, t) },
              { label: t('simulatorStudio.runs.startedAt'), value: formatDateTime(run.started_at) },
              { label: t('simulatorStudio.runs.finishedAt'), value: run.finished_at && formatDateTime(run.finished_at) },
            ]}
          />
          <RunLinks run={run} />
          <RunSteps steps={run.steps} />
        </Stack>
      )}
    </QueryGuard>
  );
}

/** How one run goes, step by step, followed until it ends. */
export default function RunDrawer({ id, onClose }: Readonly<{ id: string | null; onClose: () => void }>) {
  const { t } = useTranslation();
  if (!id) return null;
  return (
    <DetailsDrawer open title={t('simulatorStudio.runs.title')} closeLabel={t('shell.common.close')} onClose={onClose}>
      <RunBody id={id} />
    </DetailsDrawer>
  );
}
