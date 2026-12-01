import { useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, Chip, LinearProgress, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation, type Translate } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { OPEN_STATUSES, PHASE_LABEL, QUALITY_LABEL, STATUS_COLOR, STATUS_LABEL, clock } from '../copy';
import { VIDEO_JOB_PREVIEW, type VideoJob } from '../queries';
import { CLIPS_POLL_MS } from './useClips';

export interface ClipActions {
  onCancel: (job: VideoJob) => void;
  onRetry: (job: VideoJob) => void;
  onPick: (job: VideoJob) => void;
}

/** What is happening to the clip right now, in words. */
function phaseOf(job: VideoJob, t: Translate): string {
  const phase = PHASE_LABEL[job.phase];
  return [
    phase ? t(phase) : '',
    job.phase === 'SAMPLING' && job.steps > 0 ? t('marketing.videoGen.clips.step', { vars: { step: job.step, steps: job.steps } }) : '',
    job.queue_position > 0 ? t('marketing.videoGen.clips.ahead', { vars: { count: job.queue_position } }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The clip as ComfyUI is drawing it. Read only while it is being drawn. */
function Preview({ job }: Readonly<{ job: VideoJob }>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ videoGenJob: { preview: string | null } }>(VIDEO_JOB_PREVIEW, {
    variables: { id: job.id },
    fetchPolicy: 'network-only',
    pollInterval: CLIPS_POLL_MS,
  });
  const preview = data?.videoGenJob.preview;
  if (!preview) return null;
  return <Box component="img" src={preview} alt={t('marketing.videoGen.clips.preview')} sx={{ width: '100%', borderRadius: 1 }} data-testid={`video-preview-${job.id}`} />;
}

function Progress({ job }: Readonly<{ job: VideoJob }>) {
  const { t } = useTranslation();
  const measured = job.phase === 'SAMPLING' && job.steps > 0;
  return (
    <Stack spacing={0.5} role="status">
      <LinearProgress
        variant={measured ? 'determinate' : 'indeterminate'}
        value={measured ? (job.step / job.steps) * 100 : undefined}
        aria-label={t('marketing.videoGen.clips.progressLabel')}
      />
      <Typography variant="caption">{phaseOf(job, t)}</Typography>
      {job.phase === 'SAMPLING' && <Preview job={job} />}
    </Stack>
  );
}

/** A finished clip: played here, downloaded, or chosen for the edit. */
function Finished({ job, picked, onPick }: Readonly<{ job: VideoJob; picked: boolean; onPick: ClipActions['onPick'] }>) {
  const { t } = useTranslation();
  return (
    <>
      <Box component="video" src={job.url ?? undefined} controls muted playsInline preload="metadata" sx={{ width: '100%', borderRadius: 1, bgcolor: 'common.black' }} data-testid={`video-clip-${job.id}`} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.videoGen.clips.rendered', { vars: { time: clock(job.render_ms), gpu: job.gpu_name } })}
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {picked ? (
          <Chip size="small" color="primary" label={t('marketing.videoGen.clips.picked')} />
        ) : (
          <DuncitButton size="small" onClick={() => onPick(job)} data-testid={`video-pick-${job.id}`}>
            {t('marketing.videoGen.clips.pick')}
          </DuncitButton>
        )}
        <Link href={job.url ?? undefined} download target="_blank" rel="noreferrer">
          {t('marketing.videoGen.clips.download')}
        </Link>
      </Stack>
    </>
  );
}

interface Props extends ClipActions {
  job: VideoJob;
  picked: boolean;
}

/** One clip, wherever it has got to. */
export default function ClipCard({ job, picked, onCancel, onRetry, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const open = OPEN_STATUSES.has(job.status);
  const stopped = job.status === 'FAILED' || job.status === 'CANCELLED';
  return (
    <Card variant="outlined" data-testid={`video-job-${job.id}`}>
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusChip status={job.status} colorMap={STATUS_COLOR} label={t(STATUS_LABEL[job.status])} />
            <Typography variant="caption">
              {t('marketing.videoGen.clips.facts', {
                vars: { quality: t(QUALITY_LABEL[job.quality]), width: job.width, height: job.height, seconds: (job.duration_ms / 1000).toFixed(1) },
              })}
            </Typography>
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {job.profile_label}
          </Typography>
          {job.step_downs > 0 && <Typography variant="caption">{t('marketing.videoGen.clips.smaller')}</Typography>}
          {open && job.status !== 'QUEUED' && <Progress job={job} />}
          {job.status === 'READY' && <Finished job={job} picked={picked} onPick={onPick} />}
          {job.error && <Alert severity="error">{job.error}</Alert>}
          {open && (
            <DuncitButton size="small" color="error" variant="text" onClick={() => onCancel(job)} sx={{ alignSelf: 'flex-start' }} data-testid={`video-cancel-${job.id}`}>
              {t('marketing.videoGen.clips.cancel')}
            </DuncitButton>
          )}
          {stopped && (
            <DuncitButton size="small" onClick={() => onRetry(job)} sx={{ alignSelf: 'flex-start' }} data-testid={`video-retry-${job.id}`}>
              {t('marketing.videoGen.clips.retry')}
            </DuncitButton>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
