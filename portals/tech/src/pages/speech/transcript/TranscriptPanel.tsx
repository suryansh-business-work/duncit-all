import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useState, type MouseEvent } from 'react';
import { Alert, Card, CardContent, Chip, LinearProgress, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { ANALYZE_CONVERSATION, DELETE_TRANSCRIPT, EXPORT_TRANSCRIPT, GET_TRANSCRIPT, type ResultView, type TranscriptView } from '../queries';
import { isRunning, providerLabel, saveFile, statusLabel, useAction, type Translate } from '../shared';
import AnalysisSection from './AnalysisSection';
import TranscriptLines from './TranscriptLines';

const POLL_MS = 4000;
const FORMATS = ['TXT', 'TIMESTAMPED', 'WORDS', 'JSON', 'SRT', 'VTT'] as const;

function formatLabel(format: string, t: Translate): string {
  const labels: Record<string, string> = {
    TXT: t('speech.transcript.exportTxt'),
    TIMESTAMPED: t('speech.transcript.exportTimestamped'),
    WORDS: t('speech.transcript.exportWords'),
    JSON: t('speech.transcript.exportJson'),
    SRT: t('speech.transcript.exportSrt'),
    VTT: t('speech.transcript.exportVtt'),
  };
  return labels[format];
}

function ExportMenu({ transcript }: Readonly<{ transcript: TranscriptView }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { run, pending } = useAction();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const formats = transcript.timed ? FORMATS : (['TXT', 'JSON'] as const);
  const save = (format: string) => {
    setAnchor(null);
    return run(
      'export',
      async () => {
        const { data } = await client.query({ query: EXPORT_TRANSCRIPT, variables: { transcript_id: transcript.id, format }, fetchPolicy: 'no-cache' });
        if (data) saveFile(data.exportTranscript.file_name, data.exportTranscript.mime_type, data.exportTranscript.content);
      },
      ''
    );
  };
  return (
    <>
      <DuncitButton variant="outlined" loading={pending === 'export'} aria-haspopup="menu" onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}>
        {t('speech.transcript.export')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {formats.map((format) => (
          <MenuItem key={format} onClick={() => save(format)}>
            {formatLabel(format, t)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function Facts({ transcript }: Readonly<{ transcript: TranscriptView }>) {
  const { t } = useTranslation();
  const facts = [
    t('speech.transcript.language', { vars: { language: transcript.language || t('speech.unknown') } }),
    t('speech.transcript.madeBy', { vars: { provider: providerLabel(transcript.provider, t), model: transcript.model } }),
    transcript.edited ? t('speech.transcript.edited', { vars: { name: transcript.edited_by_name } }) : '',
    transcript.redacted ? t('speech.transcript.redacted') : '',
  ].filter(Boolean);
  const speakers = transcript.diarization && transcript.diarization !== 'DONE' ? t('speech.transcript.noSpeakers', { vars: { reason: transcript.diarization } }) : '';
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {facts.map((fact) => (
          <Chip key={fact} size="small" variant="outlined" label={fact} />
        ))}
      </Stack>
      {transcript.timed ? null : <Alert severity="info">{t('speech.transcript.noTimes')}</Alert>}
      {speakers ? <Alert severity="info">{speakers}</Alert> : null}
    </Stack>
  );
}

function Waiting({ job }: Readonly<{ job: ResultView['job'] }>) {
  const { t } = useTranslation();
  if (!isRunning(job.status)) return <Alert severity="error">{job.error_message || statusLabel(job.status, t)}</Alert>;
  return (
    <Stack spacing={1} role="status">
      <Typography>{statusLabel(job.status, t)}</Typography>
      <LinearProgress variant="determinate" value={job.progress} aria-label={statusLabel(job.status, t)} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('speech.transcript.waiting')}
      </Typography>
    </Stack>
  );
}

interface Props {
  jobId: string;
  onDeleted: () => void;
}

/** One transcription: its progress, then its words beside the recording, and what was read from them. */
export default function TranscriptPanel({ jobId, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data, loading, error, refetch, stopPolling } = useQuery(GET_TRANSCRIPT, { variables: { job_id: jobId }, fetchPolicy: 'cache-and-network', pollInterval: POLL_MS });
  const [analyze] = useMutation(ANALYZE_CONVERSATION);
  const [remove] = useMutation(DELETE_TRANSCRIPT);
  const { run, pending } = useAction();
  const result = data?.getTranscript;
  const transcript = result?.transcript;
  // A finished transcript does not change by itself, and reading it again would make a new playback link.
  if (result && !isRunning(result.job.status)) stopPolling();

  const analyseNow = async (id: string) => {
    await run('analyze', () => analyze({ variables: { transcript_id: id } }), t('speech.analysis.done'));
    await refetch();
  };
  const removeNow = async (id: string) => {
    const ok = await confirm({ title: t('speech.transcript.deleteTitle'), message: t('speech.transcript.deleteMessage'), confirmLabel: t('speech.transcript.delete'), destructive: true });
    if (ok && (await run('delete', () => remove({ variables: { transcript_id: id } }), t('speech.transcript.deleted')))) onDeleted();
  };

  return (
    <QueryGuard loading={loading && !result} error={result ? undefined : error} errorText={parseApiError(error)}>
      {result ? (
        <Stack spacing={2}>
          <PageHeader
            title={result.job.file_name || t('speech.transcript.title')}
            actions={
              transcript ? (
                <Stack direction="row" spacing={1}>
                  <ExportMenu transcript={transcript} />
                  <DuncitButton variant="text" color="error" loading={pending === 'delete'} onClick={() => removeNow(transcript.id)}>
                    {t('speech.transcript.delete')}
                  </DuncitButton>
                </Stack>
              ) : null
            }
          />
          <Card variant="outlined">
            <CardContent>
              {transcript ? (
                <Stack spacing={2}>
                  <Facts transcript={transcript} />
                  <TranscriptLines transcript={transcript} mediaUrl={result.media_url ?? ''} onSaved={refetch} />
                </Stack>
              ) : (
                <Waiting job={result.job} />
              )}
            </CardContent>
          </Card>
          {transcript ? <AnalysisSection analysis={result.analysis ?? null} busy={pending === 'analyze'} onAnalyse={() => analyseNow(transcript.id)} /> : null}
        </Stack>
      ) : null}
    </QueryGuard>
  );
}
