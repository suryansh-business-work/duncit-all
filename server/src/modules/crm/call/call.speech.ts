import { registerSpeechIntegration, type CompletedTranscript, type SpeechIntegration, type SpeechJobView } from '@modules/ai/speech/integration/speech.integrations';
import { fetchLimited, registerMediaLoader } from '@modules/ai/speech/media/speech.media';
import { SpeechFailure } from '@modules/ai/speech/speech.types';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { CRM_CALL_RECORDING, CRM_DEVICE_CALL, isTwilioRecording } from './call.speech.request';
import { summarizeCall, summarizeCallInBackground } from './call.summary';

/**
 * What the CRM does with a transcribed call: it goes on the log the portal and
 * the app already show, and the call's summary follows. A correction made later
 * replaces the log's words and has the call summarised again.
 */

const CRM_ROLES = ['CRM_MANAGER', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER'];

async function onCompleted(job: SpeechJobView, transcript: CompletedTranscript): Promise<void> {
  await communicationLogService.saveTranscript(job.source_id, { transcript: transcript.text });
  summarizeCallInBackground(job.source_id);
}

async function onFailed(job: SpeechJobView, message: string): Promise<void> {
  await communicationLogService.saveTranscript(job.source_id, { error: message });
}

async function onCorrected(job: SpeechJobView, text: string): Promise<void> {
  await communicationLogService.saveTranscript(job.source_id, { transcript: text });
  // The reminder a first summary made is never made twice (call.summary.ts).
  summarizeCall(job.source_id, { force: true }).catch((error: unknown) => {
    logs.server.error('crm', 'call-summary', { error, log_id: job.source_id, msg: 'Summary after a correction failed' });
  });
}

const shared: Omit<SpeechIntegration, 'key' | 'label' | 'description'> = {
  portal: 'crm',
  default_enabled: true,
  lane: 'BATCH',
  legacy_provider: 'SARVAM',
  ephemeral: false,
  read_roles: CRM_ROLES,
  onCompleted,
  onFailed,
  onCorrected,
};

registerSpeechIntegration({ ...shared, key: CRM_DEVICE_CALL, label: 'CRM app calls', description: 'Calls made or taken on an employee’s phone, uploaded by the Duncit CRM app.' });
registerSpeechIntegration({ ...shared, key: CRM_CALL_RECORDING, label: 'CRM call recordings', description: 'Twilio calls from the CRM that have no live transcript.' });

/** Twilio keeps its recordings behind the account's own credentials. */
registerMediaLoader('TWILIO', async (url, destPath, maxBytes) => {
  if (!isTwilioRecording(url)) throw new SpeechFailure('MEDIA_UNAVAILABLE', 'That is not a Twilio recording.');
  const [sid, token] = await Promise.all([getRuntimeEnvValue('TWILIO_ACCOUNT_SID'), getRuntimeEnvValue('TWILIO_AUTH_TOKEN')]);
  const basic = Buffer.from(`${sid}:${token}`).toString('base64');
  const { bytes, contentType } = await fetchLimited(url, destPath, maxBytes, sid && token ? { Authorization: `Basic ${basic}` } : undefined);
  return { fileName: 'call.mp3', mimeType: contentType || 'audio/mpeg', sizeBytes: bytes };
});
