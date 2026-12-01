import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { WHISPER_MODELS } from '../queries';
import { playTime, type Translate } from '../shared';
import { LIMIT_SECONDS, type Recording } from './live.audio';
import LiveSetupForm from './live-setup.form';
import type { LiveValues } from './live-setup.types';
import ModelPane from './ModelPane';
import { useMicrophone, type MicrophoneProblem } from './useMicrophone';

interface Session extends LiveValues {
  id: number;
  recording: Recording;
}

function problemText(problem: Exclude<MicrophoneProblem, null>, t: Translate): string {
  const texts = { UNSUPPORTED: t('speech.live.problemUnsupported'), PERMISSION: t('speech.live.problemPermission'), LOST: t('speech.live.problemLost') };
  return texts[problem];
}

function NoModels() {
  const { t } = useTranslation();
  const open = (
    <DuncitButton size="small" variant="text" color="inherit" component={RouterLink} to="/speech/models">
      {t('speech.live.openModels')}
    </DuncitButton>
  );
  return (
    <Alert severity="info" action={open}>
      {t('speech.live.noModels')}
    </Alert>
  );
}

interface MeterProps {
  listening: boolean;
  seconds: number;
  level: number;
}

function Meter({ listening, seconds, level }: Readonly<MeterProps>) {
  const { t } = useTranslation();
  const time = playTime(seconds * 1000);
  return (
    <Stack spacing={1}>
      <Typography variant="body2">{listening ? t('speech.live.listening', { vars: { time, limit: playTime(LIMIT_SECONDS * 1000) } }) : t('speech.live.stopped', { vars: { time } })}</Typography>
      {listening ? <LinearProgress variant="determinate" value={level} aria-label={t('speech.live.level')} /> : null}
    </Stack>
  );
}

/** Tech › Speech Intelligence › Live Test. */
export default function SpeechLivePage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(WHISPER_MODELS, { fetchPolicy: 'cache-and-network' });
  const { listening, problem, seconds, level, start, stop } = useMicrophone();
  const [session, setSession] = useState<Session | null>(null);
  const installed = useMemo(() => data?.whisperModels.filter((model) => model.installed), [data]);

  const begin = async (values: LiveValues) => {
    const recording = await start();
    if (recording) setSession((before) => ({ ...values, recording, id: (before?.id ?? 0) + 1 }));
  };

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('speech.live.title')} subtitle={t('speech.live.subtitle')} />
      <QueryGuard loading={loading && !installed} error={installed ? undefined : error} errorText={parseApiError(error)}>
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              {installed?.length ? <LiveSetupForm models={installed} listening={listening} again={session !== null} onStart={begin} onStop={stop} /> : <NoModels />}
              {problem ? <Alert severity={problem === 'LOST' ? 'warning' : 'error'}>{problemText(problem, t)}</Alert> : null}
              {session ? <Meter listening={listening} seconds={seconds} level={level} /> : null}
            </Stack>
          </CardContent>
        </Card>
      </QueryGuard>
      {session ? (
        <Grid container spacing={2}>
          {session.models.map((model) => (
            <Grid key={`${session.id}-${model}`} size={{ xs: 12, md: 6 }}>
              <ModelPane model={model} language={session.language} recording={session.recording} />
            </Grid>
          ))}
        </Grid>
      ) : null}
    </Stack>
  );
}
