import { Link as RouterLink } from 'react-router';
import { Alert, Chip, LinearProgress, Link, Stack } from '@mui/material';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { formatDuration } from '../../lib/format';
import { TRIGGER_KEYS, WAIT_KEYS } from '../../lib/labels';
import type { Run } from '../../lib/types';
import { figuresOf } from './figures';
import { isActive } from './useRun';

/** Why it waits, why it failed, what was taken back. */
function Notices({ run }: Readonly<{ run: Run }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const waitKey = WAIT_KEYS[run.wait_kind];
  const failedStep = run.nodes.find((node) => node.id === run.error_node_id);
  return (
    <>
      {waitKey ? (
        <Alert severity="warning">
          {t(waitKey)}
          {run.resume_at ? `. ${t('workflows.run.waitingFor', { vars: { time: formatDateTime(new Date(run.resume_at)) } })}` : ''}{' '}
          {run.wait_kind === 'APPROVAL' ? (
            <Link component={RouterLink} to="/approvals" color="inherit">
              {t('workflows.run.openApprovals')}
            </Link>
          ) : null}
        </Alert>
      ) : null}
      {run.error_message ? (
        <Alert severity="error">
          {failedStep ? `${t('workflows.run.failedAt', { vars: { step: failedStep.title || failedStep.id } })}: ` : ''}
          {run.error_message}
        </Alert>
      ) : null}
      {run.revert_status === 'REVERTED' ? <Alert severity="success">{t('workflows.run.reverted', { vars: { name: run.reverted_by_name } })}</Alert> : null}
      {run.revert_status === 'PARTIAL' ? <Alert severity="warning">{t('workflows.run.revertPartly', { vars: { name: run.reverted_by_name } })}</Alert> : null}
      {run.revert_status === 'FAILED' ? <Alert severity="error">{t('workflows.run.revertFailed')}</Alert> : null}
    </>
  );
}

/** How far a run is, how long it worked and what it used. */
export default function RunSummary({ run }: Readonly<{ run: Run }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const figures = figuresOf(run);
  const triggerKey = TRIGGER_KEYS[run.trigger];
  const chips = [
    t('workflows.run.steps', { vars: { done: figures.done, total: figures.total } }),
    t('workflows.run.calls', { vars: { count: figures.calls } }),
    t('workflows.run.changes', { vars: { count: figures.changes } }),
    t('workflows.run.tokens', { vars: { count: figures.tokens } }),
    formatDateTime(new Date(run.created_at)),
    [triggerKey ? t(triggerKey) : run.trigger, run.started_by_name].filter(Boolean).join(', '),
  ];
  return (
    <Stack spacing={1} sx={{ px: 1.5, pb: 1 }} data-testid="workflow-run-summary">
      {isActive(run.status) ? (
        <LinearProgress
          variant={run.status === 'RUNNING' && figures.done === 0 ? 'indeterminate' : 'determinate'}
          value={figures.total ? Math.round((figures.done / figures.total) * 100) : 0}
          aria-label={t('workflows.run.steps', { vars: { done: figures.done, total: figures.total } })}
        />
      ) : null}
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
        <Chip size="small" color="primary" icon={<TimerOutlinedIcon />} label={`${t('workflows.run.elapsed')}: ${formatDuration(run.active_ms, t)}`} data-testid="workflow-run-time" />
        {chips.map((chip) => (
          <Chip key={chip} size="small" variant="outlined" label={chip} />
        ))}
      </Stack>
      <Notices run={run} />
    </Stack>
  );
}
