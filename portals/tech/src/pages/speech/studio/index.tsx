import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { uploadFileWithTicket } from '@duncit/media-picker';
import { BackButton, PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import JobsTable from '../JobsTable';
import { CREATE_RECORDING_UPLOAD, SPEECH_AVAILABILITY, TRANSCRIBE_AUDIO, TRANSCRIBE_VIDEO, type JobRow } from '../queries';
import { useAction } from '../shared';
import TranscriptPanel from '../transcript/TranscriptPanel';
import StudioUploadForm from './studio-upload.form';
import type { StudioValues } from './studio-upload.types';

const STUDIO = 'speech_studio';
const PARAM = 'job';

/** The one-time link's two halves, as the shared uploader takes them. */
function passOf(uploadUrl: string) {
  const url = new URL(uploadUrl);
  return { uploadUrl: `${url.origin}${url.pathname}`, ticket: url.searchParams.get('ticket') ?? '' };
}

/** Upload privately, then ask for the transcript. Resolves to the job. */
function useTranscribe() {
  const { t } = useTranslation();
  const [link] = useMutation(CREATE_RECORDING_UPLOAD);
  const [audio] = useMutation(TRANSCRIBE_AUDIO);
  const [video] = useMutation(TRANSCRIBE_VIDEO);
  const [progress, setProgress] = useState<number | null>(null);
  const start = useCallback(
    async ({ file, ...options }: StudioValues): Promise<string> => {
      setProgress(0);
      try {
        const pass = (await link({ variables: { file_name: file.name, mime_type: file.type || null } })).data?.createRecordingUpload;
        if (!pass) throw new Error(t('speech.studio.failed'));
        const stored = await uploadFileWithTicket(file, passOf(pass.upload_url), setProgress);
        const input = { file_id: String(stored.id), ...options };
        const isVideo = String(stored.mime_type).startsWith('video/');
        const job = isVideo ? (await video({ variables: { input } })).data?.transcribeVideo : (await audio({ variables: { input } })).data?.transcribeAudio;
        if (!job) throw new Error(t('speech.studio.failed'));
        return job.id;
      } finally {
        setProgress(null);
      }
    },
    [link, audio, video, t]
  );
  return { start, progress };
}

/** Tech › Speech Intelligence › Transcription Studio. */
export default function SpeechStudioPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const refetchRef = useRef<(() => void) | null>(null);
  const { data, loading, error } = useQuery(SPEECH_AVAILABILITY, { fetchPolicy: 'cache-and-network' });
  const { start, progress } = useTranscribe();
  const { run } = useAction();
  const availability = data?.speechAvailability;
  const jobId = params.get(PARAM);

  const open = useCallback((id: string) => setParams({ [PARAM]: id }), [setParams]);
  const openJob = useCallback((job: JobRow) => open(job.id), [open]);
  const submit = (values: StudioValues) => run('start', async () => open(await start(values)), '');

  if (jobId) {
    return (
      <Stack spacing={2}>
        <BackButton onClick={() => setParams({})}>{t('speech.studio.back')}</BackButton>
        <TranscriptPanel jobId={jobId} onDeleted={() => setParams({})} />
      </Stack>
    );
  }
  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('speech.studio.title')} subtitle={t('speech.studio.subtitle')} />
      <QueryGuard loading={loading && !availability} error={availability ? undefined : error} errorText={parseApiError(error)}>
        {availability ? (
          <Card variant="outlined">
            <CardContent>
              {availability.available ? (
                <StudioUploadForm maxMb={availability.max_file_mb} maxMinutes={availability.max_duration_minutes} progress={progress} onSubmit={submit} />
              ) : (
                <Alert severity="warning">{t('speech.studio.unavailable')}</Alert>
              )}
            </CardContent>
          </Card>
        ) : null}
      </QueryGuard>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {t('speech.studio.mine')}
      </Typography>
      <JobsTable tableId="tech-speech-studio" refetchRef={refetchRef} integration={STUDIO} onOpen={openJob} />
    </Stack>
  );
}
