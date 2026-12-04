import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { crmCallHasTranscript, crmFormatCallCost } from '@duncit/utils';

import { CrmAppRequestTranscriptDocument, CrmAppSummarizeCallDocument } from '@/graphql/leadTabsB';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { CommsSummary } from './tabs/CommsSummary';
import { CommsTranscript, CommsTranscriptState } from './tabs/CommsTranscript';
import { TabAlert } from './tabs/TabAlert';
import type { CommLog } from './CommLogItem';
import { RecordingPlayer } from './RecordingPlayer';

type Busy = 'transcript' | 'summary' | null;

/** What the carrier billed (once it reported it), the seconds it counted and why the call ended. */
function CallBilling({ log }: Readonly<{ log: CommLog }>) {
  const { t } = useTranslation();
  if (!log.call_provider) return null;
  const cost = crmFormatCallCost(log.cost_amount, log.cost_currency);
  const parts = [
    `${t('crm.call.costLabel')}: ${cost || t('crm.call.costPending')}`,
    log.billed_seconds == null
      ? ''
      : t('crm.call.billedSeconds', { vars: { seconds: log.billed_seconds } }),
    log.hangup_cause ? t('crm.call.hangupCause', { vars: { cause: log.hangup_cause } }) : '',
  ].filter(Boolean);
  return (
    <Text color="$muted" fontSize="$2" testID={`comm-billing-${log.id}`}>
      {parts.join(' · ')}
    </Text>
  );
}

/**
 * A call's caller-ID number, what its carrier billed, its recording, its
 * transcript (by speaker when transcribed live) or where the transcript stands
 * with Get / Retry, and its AI summary with Generate / Retry — the portal's
 * call log details.
 */
export function CallDetails({
  log,
  onChanged,
}: Readonly<{ log: CommLog; onChanged?: () => void }>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  // Logs from before live transcription carry no segments.
  const segments = log.transcript_segments ?? [];
  const hasTranscript = crmCallHasTranscript({ ...log, transcript_segments: segments });

  const run = async (kind: Exclude<Busy, null>) => {
    setBusy(kind);
    setError(null);
    try {
      const vars = { id: log.id };
      await (kind === 'transcript'
        ? gqlRequest(CrmAppRequestTranscriptDocument, vars)
        : gqlRequest(CrmAppSummarizeCallDocument, vars));
      onChanged?.();
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(null);
    }
  };
  const start = (kind: Exclude<Busy, null>) =>
    fireAndForget(run(kind), logs.crmApp, 'crm-app/CallDetails', kind);

  return (
    <YStack gap="$2">
      {log.from_number ? (
        <Text color="$muted" fontSize="$2">
          {t('crm.call.fromNumber', { vars: { number: log.from_number } })}
        </Text>
      ) : null}
      <CallBilling log={log} />
      {log.recording_url ? (
        <RecordingPlayer id={log.id} url={log.recording_url} seconds={log.duration_seconds} />
      ) : null}
      {hasTranscript ? (
        <CommsTranscript transcript={log.transcript} segments={segments} />
      ) : (
        <CommsTranscriptState
          transcriptStatus={log.transcript_status}
          recordingUrl={log.recording_url}
          busy={busy === 'transcript'}
          onRequest={() => start('transcript')}
        />
      )}
      <CommsSummary
        summary={log.summary}
        canSummarize={hasTranscript}
        busy={busy === 'summary'}
        onSummarize={() => start('summary')}
      />
      {error ? (
        <TabAlert tone="danger" onClose={() => setError(null)} testID="comm-error">
          {error}
        </TabAlert>
      ) : null}
    </YStack>
  );
}
