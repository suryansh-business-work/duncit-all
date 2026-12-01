import { Alert, Typography } from '@mui/material';
import PauseCircleOutlinedIcon from '@mui/icons-material/PauseCircleOutlined';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { PAUSE_ALL, RESUME_ALL } from '../../graphql/operations';
import type { Settings } from '../../lib/types';
import { useAction } from '../../lib/useAction';

/** Stops or carries on every workflow at once. The answer carries the settings, so the page follows it. */
export default function PauseCard({ settings }: Readonly<{ settings: Settings }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const confirm = useConfirm();
  const { act, busy } = useAction();
  const refetch = ['WorkflowSettings'];
  const pause = async () => {
    const sure = await confirm({ title: t('workflows.settings.pauseConfirm'), message: t('workflows.settings.pauseHint'), confirmLabel: t('workflows.settings.pauseAll'), destructive: true });
    if (sure) await act(PAUSE_ALL, {}, { done: t('workflows.settings.pausedNow'), refetch });
  };
  const resume = () => act(RESUME_ALL, {}, { done: t('workflows.settings.resumed'), refetch });
  return (
    <SectionCard
      title={t('workflows.settings.pauseTitle')}
      action={
        settings.paused ? (
          <DuncitButton variant="contained" startIcon={<PlayCircleOutlinedIcon />} onClick={resume} disabled={busy}>
            {t('workflows.settings.resumeAll')}
          </DuncitButton>
        ) : (
          <DuncitButton variant="outlined" color="error" startIcon={<PauseCircleOutlinedIcon />} onClick={pause} disabled={busy}>
            {t('workflows.settings.pauseAll')}
          </DuncitButton>
        )
      }
    >
      {settings.paused ? (
        <Alert severity="warning">
          {t('workflows.settings.pausedBy', { vars: { name: settings.paused_by_name, time: settings.paused_at ? formatDateTime(new Date(settings.paused_at)) : '' } })}
        </Alert>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('workflows.settings.pauseHint')}
        </Typography>
      )}
    </SectionCard>
  );
}
