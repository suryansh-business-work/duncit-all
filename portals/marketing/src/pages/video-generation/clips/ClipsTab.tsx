import { useState } from 'react';
import { Alert, Box, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation, type Translate } from '@duncit/shell';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { NOTE_LABEL, QUALITY_LABEL, REASON_LABEL, clock } from '../copy';
import { CANCEL_VIDEO_JOB, GENERATE_VIDEO_CLIPS, PICK_VIDEO_TAKE, RETRY_VIDEO_JOB, type VideoEstimate, type VideoJob, type VideoProject, type VideoQuality, type VideoScene, type VideoSetup } from '../queries';
import { useVideoAction } from '../useVideoAction';
import ClipCard, { type ClipActions } from './ClipCard';
import { totalTime, useClips, useEstimates, useModelChoice } from './useClips';

const QUALITIES: readonly VideoQuality[] = ['DRAFT', 'FINAL'];
const REFRESH = { refetch: ['MarketingVideoJobs'] };

/** The clip a scene goes into the edit with: the picked one, else its newest finished one. */
export function usedClip(project: Pick<VideoProject, 'takes'>, sceneId: string, jobs: readonly VideoJob[]): string {
  const picked = project.takes.find((take) => take.scene_id === sceneId)?.job_id;
  return picked ?? jobs.find((job) => job.scene_id === sceneId && job.status === 'READY')?.id ?? '';
}

function estimateLine(estimate: VideoEstimate | undefined, t: Translate): string {
  if (!estimate) return '';
  const size = `${estimate.width}×${estimate.height}, ${(estimate.duration_ms / 1000).toFixed(1)} s`;
  const time = estimate.eta_ms === null ? '' : t('marketing.videoGen.clips.timeKnown', { vars: { time: clock(estimate.eta_ms) } });
  const notes = estimate.notes.map((note) => (NOTE_LABEL[note] ? t(NOTE_LABEL[note]) : note));
  return [size, time, ...notes].filter(Boolean).join(' · ');
}

interface SceneProps extends ClipActions {
  project: VideoProject;
  scene: VideoScene;
  number: number;
  jobs: readonly VideoJob[];
  estimate: VideoEstimate | undefined;
  onGenerate?: () => void;
}

function SceneClips({ project, scene, number, jobs, estimate, onGenerate, ...actions }: Readonly<SceneProps>) {
  const { t } = useTranslation();
  const mine = jobs.filter((job) => job.scene_id === scene.id);
  const used = usedClip(project, scene.id, jobs);
  return (
    <SectionCard
      title={[t('marketing.videoGen.think.sceneNumber', { vars: { number } }), scene.title].filter(Boolean).join(': ')}
      subtitle={estimateLine(estimate, t)}
      action={
        <DuncitButton size="small" disabled={!onGenerate} onClick={onGenerate} data-testid={`video-generate-${scene.id}`}>
          {t('marketing.videoGen.clips.generateOne')}
        </DuncitButton>
      }
    >
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        {scene.visual_prompt}
      </Typography>
      {mine.length === 0 && <Typography variant="body2">{t('marketing.videoGen.clips.none')}</Typography>}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 2 }}>
        {mine.map((job) => (
          <ClipCard key={job.id} job={job} picked={job.id === used} {...actions} />
        ))}
      </Box>
    </SectionCard>
  );
}

/** Generate the clips on the paired computer, follow them, and choose the ones for the edit. */
export default function ClipsTab({ project, setup }: Readonly<{ project: VideoProject; setup: VideoSetup }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [quality, setQuality] = useState<VideoQuality>('DRAFT');
  const { jobs, loading, error } = useClips(project.id);
  const { usable, model, choose } = useModelChoice(setup.models);
  const estimates = useEstimates(project.id, quality, model);
  const generate = useVideoAction(GENERATE_VIDEO_CLIPS, { done: t('marketing.videoGen.clips.started'), ...REFRESH });
  const cancel = useVideoAction(CANCEL_VIDEO_JOB, REFRESH);
  const retry = useVideoAction(RETRY_VIDEO_JOB, REFRESH);
  const pick = useVideoAction(PICK_VIDEO_TAKE);
  const scenes = project.plan?.scenes ?? [];

  const start = async (chosen: readonly VideoScene[], modelKey: string, modelLabel: string) => {
    const ids = chosen.map((scene) => scene.id);
    const total = totalTime(estimates, ids);
    const time = total === null ? t('marketing.videoGen.clips.timeUnknown') : t('marketing.videoGen.clips.timeKnown', { vars: { time: clock(total) } });
    const ok = await confirm({
      title: t('marketing.videoGen.clips.confirmTitle', { vars: { count: ids.length } }),
      message: t('marketing.videoGen.clips.confirmMessage', { vars: { quality: t(QUALITY_LABEL[quality]), model: modelLabel, time } }),
      confirmLabel: t('marketing.videoGen.clips.generateOne'),
    });
    if (ok) await generate.run({ id: project.id, scene_ids: ids, quality, profile_key: modelKey });
  };
  const ready = setup.ready && model !== null;
  const starter = (chosen: readonly VideoScene[]) => (ready && !generate.busy ? () => start(chosen, model.key, model.label) : undefined);

  if (scenes.length === 0) return <Alert severity="info">{t('marketing.videoGen.clips.noPlan')}</Alert>;
  return (
    <QueryGuard loading={loading} error={error}>
      <Stack spacing={2} data-testid="video-clips">
        <SectionCard title={t('marketing.videoGen.clips.title')} subtitle={t('marketing.videoGen.clips.subtitle')}>
          <Stack spacing={1.5}>
            {setup.reasons.map((reason) => (
              <Alert key={reason} severity="warning">
                {t(REASON_LABEL[reason])}
              </Alert>
            ))}
            {setup.ready && !model && <Alert severity="info">{t('marketing.videoGen.clips.noModel')}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <TextField select size="small" label={t('marketing.videoGen.clips.quality')} value={quality} onChange={(event) => setQuality(event.target.value as VideoQuality)} sx={{ minWidth: 160 }} slotProps={{ htmlInput: { 'data-testid': 'video-quality' } }}>
                {QUALITIES.map((item) => (
                  <MenuItem key={item} value={item}>
                    {t(QUALITY_LABEL[item])}
                  </MenuItem>
                ))}
              </TextField>
              {model && (
                <TextField select size="small" label={t('marketing.videoGen.clips.model')} value={model.key} onChange={(event) => choose(event.target.value)} sx={{ minWidth: 240 }} slotProps={{ htmlInput: { 'data-testid': 'video-model' } }}>
                  {usable.map((item) => (
                    <MenuItem key={item.key} value={item.key}>
                      {item.label}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <DuncitButton variant="contained" loading={generate.busy} disabled={!ready} onClick={starter(scenes)} data-testid="video-generate-all">
                {t('marketing.videoGen.clips.generateAll')}
              </DuncitButton>
            </Stack>
          </Stack>
        </SectionCard>
        {scenes.map((scene, index) => (
          <SceneClips
            key={scene.id}
            project={project}
            scene={scene}
            number={index + 1}
            jobs={jobs}
            estimate={estimates.get(scene.id)}
            onGenerate={starter([scene])}
            onCancel={(job) => cancel.run({ id: job.id })}
            onRetry={(job) => retry.run({ id: job.id })}
            onPick={(job) => pick.run({ id: project.id, scene_id: scene.id, job_id: job.id })}
          />
        ))}
      </Stack>
    </QueryGuard>
  );
}
