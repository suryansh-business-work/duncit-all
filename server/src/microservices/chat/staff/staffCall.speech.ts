import { GraphQLError } from 'graphql';
import { isObjectIdOrHexString } from 'mongoose';
import { registerSpeechIntegration } from '@modules/ai/speech/integration/speech.integrations';
import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import { logs } from '@observability/log';
import { StaffCallModel } from './staffCall.model';
import type { RecordingConsent } from './staffCallConsent';

/** Calls between coworkers, turned into text when both of them knew about the recording. */
export const STAFF_CALL = 'staff_call';

registerSpeechIntegration({
  key: STAFF_CALL,
  portal: 'employee',
  label: 'Staff calls',
  description: 'Calls between coworkers in staff chat, recorded after the other person allowed it. Only the two of them read the transcript.',
  default_enabled: true,
  lane: 'BATCH',
  legacy_provider: null,
  ephemeral: false,
  read_roles: [],
  participants_only: true,
  canRead: async (user, job) =>
    isObjectIdOrHexString(job.source_id) && (await StaffCallModel.exists({ _id: job.source_id, $or: [{ from_user_id: user.id }, { to_user_id: user.id }] })) !== null,
});

/**
 * Queue a call's recording. Only one the other person allowed, and only for the
 * person they allowed it to. A queue that refuses never costs the recording.
 */
export async function transcribeStaffCall(callId: string, consent: RecordingConsent | null, meId: string, url: string): Promise<void> {
  if (consent?.requested_by !== meId) return;
  try {
    await enqueueTranscription({
      integration: STAFF_CALL,
      source_id: callId,
      media: { kind: 'MEDIA_URL', value: url },
      requested_by: meId,
      file_name: 'call-recording.mp4',
      mime_type: 'video/mp4',
    });
  } catch (error) {
    if (!(error instanceof GraphQLError)) throw error;
    logs.server.info('staffChat', 'transcribe', { call_id: callId, msg: `Not transcribed: ${error.message}` });
  }
}
