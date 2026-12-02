import { Box, Chip, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { formatTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { crmCallHasTranscript, crmFormatCallCost, crmTranscriptLabelKey } from '@duncit/utils';
import { TranscriptWave } from './statusVisuals';
import CallSummaryCard from './CallSummaryCard';
import CallRecordingPlayer from './CallRecordingPlayer';
import type { CommunicationLogItem } from '../../api/comms.gql';


interface Props {
  log: CommunicationLogItem;
  onRequestTranscript: (id: string) => void;
  onSummarize: (id: string) => void;
  refreshing?: boolean;
  summarizing?: boolean;
}

/** What the carrier billed (or that it has not said yet), the billed seconds and why the call ended. */
function CallCostLine({ log }: Readonly<{ log: CommunicationLogItem }>) {
  const { t } = useTranslation();
  // Only calls placed through a carrier have a bill; SIM calls and emails do not.
  if (!log.call_provider) return null;
  const cost = crmFormatCallCost(log.cost_amount, log.cost_currency);
  const parts = [cost ? `${t('crm.call.costLabel')}: ${cost}` : t('crm.call.costPending')];
  if (log.billed_seconds != null) parts.push(t('crm.call.billedSeconds', { vars: { seconds: String(log.billed_seconds) } }));
  if (log.hangup_cause) parts.push(t('crm.call.hangupCause', { vars: { cause: log.hangup_cause } }));
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="call-cost">
      {parts.join(' · ')}
    </Typography>
  );
}

/** One call's transcript (by speaker when it was transcribed live), AI summary, cost and recording. */
export default function CallLogDetails({ log, onRequestTranscript, onSummarize, refreshing, summarizing }: Readonly<Props>) {
  const { t } = useTranslation();
  const segments = log.transcript_segments ?? [];
  const hasTranscript = crmCallHasTranscript(log);

  const transcript = segments.length > 0 ? (
    <Stack component="ol" spacing={0.75} sx={{ listStyle: 'none', m: 0, p: 0, mt: 0.5 }}>
      {segments.map((s) => (
        <Box component="li" key={`${s.speaker}-${s.seq}`}>
          <Typography variant="caption" sx={{ color: s.speaker === 'AGENT' ? 'primary.main' : 'secondary.main', fontWeight: 700 }}>
            {s.speaker === 'AGENT' ? t('crm.call.speakerAgent') : t('crm.call.speakerLead')}
            {s.at ? ` · ${formatTime(new Date(s.at))}` : ''}
          </Typography>
          <Typography variant="body2">{s.text}</Typography>
        </Box>
      ))}
    </Stack>
  ) : (
    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
      {log.transcript}
    </Typography>
  );

  return (
    <Stack spacing={1} sx={{ width: '100%' }}>
      {log.from_number && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crm.call.fromNumber', { vars: { number: log.from_number } })}
        </Typography>
      )}
      <CallCostLine log={log} />
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {hasTranscript ? (
          <Box sx={{ width: '100%' }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TranscriptWave />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('crm.components.transcript')}
              </Typography>
            </Stack>
            {transcript}
          </Box>
        ) : (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip size="small" variant="outlined" color={log.transcript_status === 'FAILED' ? 'error' : 'default'} label={t(crmTranscriptLabelKey(log))} />
            {log.recording_url && (
              <DuncitButton size="small" variant="outlined" startIcon={<RefreshIcon />} onClick={() => onRequestTranscript(log.id)} disabled={refreshing}>
                {log.transcript_status === 'FAILED' ? t('crm.call.retryTranscript') : t('crm.call.getTranscript')}
              </DuncitButton>
            )}
          </Stack>
        )}
        {log.recording_url && <CallRecordingPlayer url={log.recording_url} />}
      </Stack>
      <CallSummaryCard summary={log.summary} canSummarize={hasTranscript} busy={!!summarizing} onSummarize={() => onSummarize(log.id)} />
    </Stack>
  );
}
