import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { CopyButton, SectionCard } from '@duncit/ui';
import { VideoScenesForm } from '../../../forms/video-scenes';
import { PACING_LABEL } from '../copy';
import { PLAN_VIDEO, SAVE_VIDEO_SCENES, type VideoPlan, type VideoProject } from '../queries';
import { useVideoAction } from '../useVideoAction';
import ScoreCard from './ScoreCard';

function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <Box>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {value}
      </Typography>
    </Box>
  );
}

function PlanSummary({ plan }: Readonly<{ plan: VideoPlan }>) {
  const { t } = useTranslation();
  const caption = [plan.caption, plan.hashtags.join(' ')].filter(Boolean).join('\n\n');
  return (
    <SectionCard
      title={t('marketing.videoGen.think.strategy')}
      action={<CopyButton text={caption} label={t('marketing.videoGen.think.copyCaption')} doneMessage={t('marketing.videoGen.copied')} failedMessage={t('marketing.videoGen.copyFailed')} />}
    >
      <Stack spacing={1.5}>
        <Typography variant="body2">{plan.strategy}</Typography>
        <Line label={t('marketing.videoGen.think.hook')} value={plan.hook} />
        <Line label={t('marketing.videoGen.think.caption')} value={caption} />
        <Line label={t('marketing.videoGen.think.cta')} value={plan.cta} />
        <Line label={t('marketing.videoGen.think.pacing')} value={t(PACING_LABEL[plan.pacing])} />
        {plan.music_mood && <Line label={t('marketing.videoGen.think.music')} value={plan.music_mood} />}
      </Stack>
    </SectionCard>
  );
}

/** Deep Think: plan the video, read the plan and its marks, and edit the scenes. */
export default function ThinkTab({ project }: Readonly<{ project: VideoProject }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const think = useVideoAction(PLAN_VIDEO);
  const save = useVideoAction(SAVE_VIDEO_SCENES, { done: t('marketing.videoGen.think.saved') });
  const { plan, plan_status } = project;
  const planning = plan_status === 'PLANNING';

  const start = async () => {
    const ok =
      !plan ||
      (await confirm({
        title: t('marketing.videoGen.think.againTitle'),
        message: t('marketing.videoGen.think.againMessage'),
        confirmLabel: t('marketing.videoGen.think.again'),
      }));
    if (ok) await think.run({ id: project.id });
  };

  return (
    <Stack spacing={2} data-testid="video-think">
      <SectionCard
        title={t('marketing.videoGen.think.title')}
        subtitle={t('marketing.videoGen.think.subtitle')}
        action={
          <DuncitButton variant="contained" startIcon={<AutoAwesomeIcon />} loading={think.busy || planning} onClick={start} data-testid="video-think-run">
            {plan ? t('marketing.videoGen.think.again') : t('marketing.videoGen.think.run')}
          </DuncitButton>
        }
      >
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {project.idea}
        </Typography>
        <Box role="status" sx={{ mt: 1 }}>
          {planning && (
            <>
              <LinearProgress aria-label={t('marketing.videoGen.think.planning')} />
              <Typography variant="body2">{t('marketing.videoGen.think.planning')}</Typography>
            </>
          )}
        </Box>
        {plan_status === 'FAILED' && (
          <Alert severity="error">
            {t('marketing.videoGen.think.failed')}: {project.plan_error}
          </Alert>
        )}
        {plan_status === 'NONE' && <Typography variant="body2">{t('marketing.videoGen.think.none')}</Typography>}
      </SectionCard>
      {plan && (
        <>
          <PlanSummary plan={plan} />
          <ScoreCard score={project.score} />
          <Typography variant="h6" component="h2">
            {t('marketing.videoGen.think.scenes')}
          </Typography>
          <VideoScenesForm scenes={plan.scenes} submitting={save.busy} onSubmit={(scenes) => save.run({ id: project.id, scenes })} />
        </>
      )}
    </Stack>
  );
}
