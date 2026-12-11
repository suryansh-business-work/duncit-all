import { GraphQLError } from 'graphql';
import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import { MIXED_LANGUAGE } from '@modules/ai/speech/speech.constants';
import type { SpeechMediaRef } from '@modules/ai/speech/speech.types';

/** Asking for a call's transcript. Apart from call.speech.ts, which owns what happens when it is ready, so the log service can ask without importing itself. */

export const CRM_CALL_RECORDING = 'crm_call_recording';
export const CRM_DEVICE_CALL = 'crm_device_call';
const DEVICE_MODE = 'DEVICE';
const TWILIO_HOST = 'api.twilio.com';

export function isTwilioRecording(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === TWILIO_HOST;
  } catch {
    return false;
  }
}

const refOf = (url: string, privateFileId?: string | null): SpeechMediaRef => {
  // A recording copied into our private store (Vobiz) is read straight off disk.
  if (privateFileId) return { kind: 'PRIVATE_FILE', value: privateFileId };
  return { kind: isTwilioRecording(url) ? 'TWILIO' : 'MEDIA_URL', value: url };
};

export interface CallTranscriptRequest {
  log_id: string;
  recording_url: string;
  /** `vps-private:<name>` when the recording is in our private store. */
  recording_file_id?: string | null;
  mode: string | null;
  requested_by: string;
  file_name?: string | null;
  content_type?: string | null;
  force?: boolean;
}

/**
 * Queue the recording. Returns why it was not, for the log to show; '' when it was.
 * A sales call moves between Hindi and English, often inside one sentence, so
 * its language is worked out phrase by phrase (MIXED) instead of once.
 */
export async function requestCallTranscript(request: CallTranscriptRequest): Promise<string> {
  try {
    await enqueueTranscription({
      integration: request.mode === DEVICE_MODE ? CRM_DEVICE_CALL : CRM_CALL_RECORDING,
      source_id: request.log_id,
      media: refOf(request.recording_url, request.recording_file_id),
      requested_by: request.requested_by,
      file_name: request.file_name ?? undefined,
      mime_type: request.content_type ?? undefined,
      priority: 'HIGH',
      force: request.force,
      options: { language: MIXED_LANGUAGE },
    });
    return '';
  } catch (error) {
    if (error instanceof GraphQLError) return error.message;
    throw error;
  }
}
