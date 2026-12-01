import { Panel, useReactFlow } from '@xyflow/react';
import { Paper, Stack, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import FitScreenIcon from '@mui/icons-material/FitScreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import RemoveIcon from '@mui/icons-material/Remove';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { fireAndForget } from '@duncit/logs';
import { workflowsLog } from '../lib/logger';

interface Props {
  fullScreen: boolean;
  onFullScreen: (value: boolean) => void;
}

/** Zoom, show everything and full screen, each a named button. */
export default function CanvasControls({ fullScreen, onFullScreen }: Readonly<Props>) {
  const { t } = useTranslation();
  const flow = useReactFlow();
  const go = (work: Promise<boolean>) => fireAndForget(work, workflowsLog, 'WorkflowCanvas', 'viewport');
  const screenLabel = t(fullScreen ? 'workflows.builder.exitFullScreen' : 'workflows.builder.fullScreen');
  return (
    <Panel position="bottom-left">
      <Paper variant="outlined">
        <Stack direction="row">
          <Tooltip title={t('workflows.builder.zoomIn')}>
            <DuncitIconButton size="small" aria-label={t('workflows.builder.zoomIn')} onClick={() => go(flow.zoomIn())}>
              <AddIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
          <Tooltip title={t('workflows.builder.zoomOut')}>
            <DuncitIconButton size="small" aria-label={t('workflows.builder.zoomOut')} onClick={() => go(flow.zoomOut())}>
              <RemoveIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
          <Tooltip title={t('workflows.builder.fit')}>
            <DuncitIconButton size="small" aria-label={t('workflows.builder.fit')} onClick={() => go(flow.fitView({ padding: 0.2, maxZoom: 1 }))}>
              <FitScreenIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
          <Tooltip title={screenLabel}>
            <DuncitIconButton size="small" aria-label={screenLabel} onClick={() => onFullScreen(!fullScreen)}>
              {fullScreen ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
            </DuncitIconButton>
          </Tooltip>
        </Stack>
      </Paper>
    </Panel>
  );
}
