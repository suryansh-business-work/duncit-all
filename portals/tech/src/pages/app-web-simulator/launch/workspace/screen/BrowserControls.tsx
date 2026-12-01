import { Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import RefreshIcon from '@mui/icons-material/Refresh';
import ScreenRotationIcon from '@mui/icons-material/ScreenRotation';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorStepAction } from '@duncit/gql-types';
import type { Steps } from '../useSteps';
import { PathForm } from './path';

/** Back, forward, reload, turn and go to a path: each is a step, so each is written in the log. */
export default function BrowserControls({ steps }: Readonly<{ steps: Steps }>) {
  const { t } = useTranslation();
  const { runSteps, running } = steps;
  const one = (action: SimulatorStepAction) => () => runSteps([{ action }]);
  return (
    <Stack direction="row" spacing={0.5} useFlexGap role="group" aria-label={t('simulator.browse.group')} sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <DuncitIconButton aria-label={t('simulator.browse.back')} disabled={running} onClick={one('BACK')}>
        <ArrowBackIcon />
      </DuncitIconButton>
      <DuncitIconButton aria-label={t('simulator.browse.forward')} disabled={running} onClick={one('FORWARD')}>
        <ArrowForwardIcon />
      </DuncitIconButton>
      <DuncitIconButton aria-label={t('simulator.browse.reload')} disabled={running} onClick={one('RELOAD')}>
        <RefreshIcon />
      </DuncitIconButton>
      <DuncitIconButton aria-label={t('simulator.browse.rotate')} disabled={running} onClick={one('ROTATE')}>
        <ScreenRotationIcon />
      </DuncitIconButton>
      <PathForm busy={running} onSubmit={(path) => runSteps([{ action: 'NAVIGATE', url: path }])} />
    </Stack>
  );
}
