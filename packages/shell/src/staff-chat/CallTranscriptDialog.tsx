import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import { STAFF_CALL_TRANSCRIPT, type StaffCallTranscript } from './queries';
import { callDuration } from './timeline';

interface Props {
  callId: string;
  onClose: () => void;
}

const POLL_MS = 5000;
const FINISHED = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);

/** The words of one call. They are what people said: shown as text and nothing else. */
function Transcript({ result }: Readonly<{ result: StaffCallTranscript }>) {
  const { t } = useTranslation();
  const { job, transcript, analysis } = result;

  if (!FINISHED.has(job.status)) {
    return (
      <Stack spacing={1} role="status">
        <Typography variant="body2">{t('shell.chat.transcript.working')}</Typography>
        <LinearProgress variant={job.progress > 0 ? 'determinate' : 'indeterminate'} value={job.progress} />
      </Stack>
    );
  }
  if (!transcript) return <Alert severity="warning">{t('shell.chat.transcript.failed')}</Alert>;
  if (transcript.segments.length === 0) return <Alert severity="info">{t('shell.chat.transcript.silent')}</Alert>;

  return (
    <Stack spacing={2}>
      {analysis?.summary && (
        <Stack spacing={0.5}>
          <Typography variant="subtitle2">{t('shell.chat.transcript.summary')}</Typography>
          <Typography variant="body2">{analysis.summary}</Typography>
        </Stack>
      )}
      {transcript.segments.map((segment) => (
        <Stack key={`${segment.start_ms}-${segment.text}`} direction="row" spacing={1.5}>
          <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
            {callDuration(Math.floor(segment.start_ms / 1000))}
          </Typography>
          <Typography variant="body2">{segment.text}</Typography>
        </Stack>
      ))}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('shell.chat.transcript.machine')}
      </Typography>
    </Stack>
  );
}

/** A call's transcript, read when it is opened and watched until it is ready. */
export default function CallTranscriptDialog({ callId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ speechForSource: StaffCallTranscript | null }>(STAFF_CALL_TRANSCRIPT, {
    variables: { callId },
    fetchPolicy: 'network-only',
  });
  const result = data?.speechForSource;
  const working = Boolean(result && !FINISHED.has(result.job.status));

  useEffect(() => {
    if (!working) return undefined;
    startPolling(POLL_MS);
    return stopPolling;
  }, [working, startPolling, stopPolling]);

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t('shell.chat.transcript.title')}</DialogTitle>
      <DialogContent>
        {loading && !data && <LinearProgress aria-label={t('shell.chat.transcript.title')} />}
        {error && <Alert severity="error">{error.message}</Alert>}
        {data && !result && <Alert severity="info">{t('shell.chat.transcript.none')}</Alert>}
        {result && <Transcript result={result} />}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.chat.transcript.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
