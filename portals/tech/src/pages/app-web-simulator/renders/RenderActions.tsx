import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';
import PublishIcon from '@mui/icons-material/Publish';
import ReplayIcon from '@mui/icons-material/Replay';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import TimelineIcon from '@mui/icons-material/Timeline';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import { videoPath } from '../shared/paths';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { RENDER_PENDING, RENDER_RETRYABLE } from './labels';
import PublishDialog from './publish/PublishDialog';
import { CANCEL_RENDER, RETRY_RENDER, type RenderDetail } from './queries';

interface Props {
  render: RenderDetail;
  onChanged: () => void;
  refetch: () => Promise<unknown>;
}

/** What may be done with a render: stop it, try it again, or prepare its video for publishing. */
export default function RenderActions({ render, onChanged, refetch }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { can } = useSimulatorAccess();
  const { run } = useSimulatorAction('SimulatorRender');
  const [cancel] = useMutation(CANCEL_RENDER);
  const [retry] = useMutation(RETRY_RENDER);
  const [publishing, setPublishing] = useState(false);
  const canRender = can('simulator.video.render');
  const completed = render.status === 'COMPLETED';
  const options = { variables: { id: render.id } };

  const stop = async () => {
    const agreed = await confirm({
      title: t('simulatorStudio.renders.cancelTitle'),
      message: t('simulatorStudio.renders.cancelMessage', { vars: { name: render.project_name } }),
      confirmLabel: t('simulatorStudio.renders.cancel'),
      destructive: true,
    });
    if (agreed && (await run('cancel', () => cancel(options), t('simulatorStudio.renders.cancelled')))) onChanged();
  };
  const again = async () => {
    const result = await run('retry', () => retry(options), t('simulatorStudio.renders.retried'));
    if (!result) return;
    onChanged();
    await refetch();
  };

  return (
    <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
      {completed && (
        <DuncitButton variant="contained" startIcon={<PublishIcon />} onClick={() => setPublishing(true)}>
          {t('simulatorStudio.renders.publish')}
        </DuncitButton>
      )}
      {completed && render.subtitles_url && (
        <DuncitButton variant="outlined" startIcon={<SubtitlesIcon />} href={render.subtitles_url} target="_blank" rel="noopener noreferrer">
          {t('simulatorStudio.renders.subtitles')}
        </DuncitButton>
      )}
      {canRender && RENDER_PENDING.has(render.status) && (
        <DuncitButton variant="outlined" color="error" startIcon={<CancelIcon />} onClick={stop}>
          {t('simulatorStudio.renders.cancel')}
        </DuncitButton>
      )}
      {canRender && RENDER_RETRYABLE.has(render.status) && (
        <DuncitButton variant="outlined" startIcon={<ReplayIcon />} onClick={again}>
          {t('simulatorStudio.renders.retry')}
        </DuncitButton>
      )}
      <DuncitButton startIcon={<TimelineIcon />} component={RouterLink} to={videoPath(render.project_id)}>
        {t('simulatorStudio.generation.openEditor')}
      </DuncitButton>
      {publishing && <PublishDialog render={render} onClose={() => setPublishing(false)} />}
    </Stack>
  );
}
