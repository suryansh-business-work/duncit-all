import { Box, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import StopIcon from '@mui/icons-material/Stop';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import UndoIcon from '@mui/icons-material/Undo';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { ActionsMenu, StatusChip } from '@duncit/ui';
import { MODE_KEYS, RUN_STATUS_COLORS, RUN_STATUS_KEYS } from '../../lib/labels';
import type { Run } from '../../lib/types';
import { isActive } from './useRun';

export interface RunActions {
  onBack: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: (mode: 'NOW' | 'AFTER_STEP') => void;
  onRetry: (mode: 'RETRY' | 'SKIP') => void;
  onAgain: () => void;
  onRevert: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

interface Props {
  run: Run;
  busy: boolean;
  actions: RunActions;
}

/** Play or pause, whichever the run can do now. */
function PlayPause({ run, busy, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const pausing = run.control === 'PAUSE';
  if (run.status === 'PAUSED' || pausing) {
    return (
      <DuncitButton variant="contained" startIcon={<PlayArrowIcon />} onClick={actions.onResume} disabled={busy}>
        {t('workflows.run.resume')}
      </DuncitButton>
    );
  }
  if (run.status !== 'RUNNING' && run.status !== 'QUEUED') return null;
  return (
    <DuncitButton variant="contained" startIcon={<PauseIcon />} onClick={actions.onPause} disabled={busy || run.control !== 'NONE'}>
      {t('workflows.run.pause')}
    </DuncitButton>
  );
}

/** What can be done with a run that ended. */
function EndedButtons({ run, busy, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const broken = run.status === 'FAILED' || run.status === 'STOPPED';
  return (
    <>
      {broken && run.revert_status === 'NONE' ? (
        <DuncitButton variant="contained" startIcon={<RestartAltIcon />} onClick={() => actions.onRetry('RETRY')} disabled={busy}>
          {t('workflows.run.retry')}
        </DuncitButton>
      ) : null}
      {run.status === 'FAILED' && run.revert_status === 'NONE' ? (
        <DuncitButton variant="outlined" startIcon={<SkipNextIcon />} onClick={() => actions.onRetry('SKIP')} disabled={busy}>
          {t('workflows.run.skip')}
        </DuncitButton>
      ) : null}
      <DuncitButton variant={broken ? 'outlined' : 'contained'} startIcon={<ReplayIcon />} onClick={actions.onAgain} disabled={busy}>
        {t('workflows.run.again')}
      </DuncitButton>
      {run.changes > 0 && run.revert_status !== 'REVERTED' ? (
        <DuncitButton variant="outlined" color="warning" startIcon={<UndoIcon />} onClick={actions.onRevert} disabled={busy}>
          {t('workflows.run.revert')}
        </DuncitButton>
      ) : null}
    </>
  );
}

/** A run's name, how it stands and everything that can be done with it now. */
export default function RunToolbar({ run, busy, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const active = isActive(run.status);
  const stopping = run.control === 'STOP' || run.control === 'CANCEL';
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', px: 1.5, py: 1 }}>
      <DuncitIconButton aria-label={t('workflows.run.back')} onClick={actions.onBack}>
        <ArrowBackIcon />
      </DuncitIconButton>
      <Box sx={{ minWidth: 0, flex: { xs: '1 1 calc(100% - 48px)', sm: 1 } }}>
        <Typography variant="subtitle1" component="h1" noWrap title={run.workflow_name} sx={{ fontWeight: 700 }}>
          {run.workflow_name}
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusChip status={run.status} colorMap={RUN_STATUS_COLORS} label={t(RUN_STATUS_KEYS[run.status])} data-testid="workflow-run-status" />
          <StatusChip status={run.mode} colorMap={{ LIVE: 'primary', TEST: 'default' }} variant="outlined" label={t(MODE_KEYS[run.mode])} />
          {stopping ? <Typography variant="caption">{t('workflows.run.stopping')}</Typography> : null}
          {run.control === 'PAUSE' ? <Typography variant="caption">{t('workflows.run.pausing')}</Typography> : null}
        </Stack>
      </Box>
      <PlayPause run={run} busy={busy} actions={actions} />
      {active ? (
        <>
          <DuncitButton variant="outlined" color="error" startIcon={<StopIcon />} onClick={() => actions.onStop('NOW')} disabled={busy || stopping}>
            {t('workflows.run.stop')}
          </DuncitButton>
          {run.status === 'RUNNING' ? (
            <DuncitButton startIcon={<StopCircleOutlinedIcon />} onClick={() => actions.onStop('AFTER_STEP')} disabled={busy || stopping}>
              {t('workflows.run.stopAfter')}
            </DuncitButton>
          ) : null}
        </>
      ) : (
        <EndedButtons run={run} busy={busy} actions={actions} />
      )}
      <ActionsMenu
        buttonLabel={t('workflows.common.more')}
        actions={[
          { key: 'edit', label: t('workflows.run.edit'), icon: <EditOutlinedIcon fontSize="small" />, onClick: actions.onEdit },
          { key: 'delete', label: t('workflows.run.delete'), icon: <DeleteOutlinedIcon fontSize="small" />, onClick: actions.onDelete, destructive: true, hidden: active },
        ]}
      />
    </Stack>
  );
}
