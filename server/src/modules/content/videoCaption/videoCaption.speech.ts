import { registerSpeechIntegration, type CompletedTranscript, type SpeechJobView } from '@modules/ai/speech/integration/speech.integrations';
import { TranscriptModel } from '@modules/ai/speech/transcript/transcript.model';
import { CAPTION_STAFF_ROLES } from './videoCaption.access';
import { captionOwner, parseCaptionSourceId, type CaptionOwner } from './videoCaption.owner';
import { isEditedFor, writeAutoTrack, writeAutoTracks, type CaptionKey } from './videoCaption.store';
import { segmentsToCues, translateCues } from './videoCaption.translate';

/**
 * Speech Intelligence's side of captions: a finished transcript becomes the
 * spoken language's track, and an AI translation the other one's. A result for
 * a video the owner no longer has is dropped — a newer request is on its way.
 */
export const VIDEO_CAPTIONS_INTEGRATION = 'video_captions';

interface CaptionTarget {
  key: CaptionKey;
  owner: CaptionOwner;
}

/** The owner a job was for, while it still has the video the job transcribed; null when stale. */
async function currentTarget(job: SpeechJobView): Promise<CaptionTarget | null> {
  const parsed = parseCaptionSourceId(job.source_id);
  if (!parsed) return null;
  const owner = await captionOwner(parsed.kind, parsed.id);
  if (owner?.video_url !== job.media.value) return null;
  return { key: { owner_kind: parsed.kind, owner_id: parsed.id }, owner };
}

export async function onCaptionsTranscribed(job: SpeechJobView, transcript: CompletedTranscript): Promise<void> {
  const target = await currentTarget(job);
  if (!target) return;
  const { key, owner } = target;
  const doc = await TranscriptModel.findById(transcript.transcript_id).select('segments').lean();
  const cues = segmentsToCues(doc?.segments ?? []);
  await writeAutoTrack(key, owner.language, owner.video_url, { status: 'READY', cues });
  const other = owner.language === 'en' ? 'hi' : 'en';
  // A person's own words for this video are kept, so nothing is spent translating over them.
  if (await isEditedFor(key, other, owner.video_url)) return;
  const translated = await translateCues(cues, other, job.requested_by, job.source_id);
  const result = translated.ok ? { status: 'READY' as const, cues: translated.cues } : { status: 'FAILED' as const, error: translated.message };
  await writeAutoTrack(key, other, owner.video_url, result);
}

export async function onCaptionsFailed(job: SpeechJobView, message: string): Promise<void> {
  const target = await currentTarget(job);
  if (target) await writeAutoTracks(target.key, target.owner.video_url, { status: 'FAILED', error: message });
}

registerSpeechIntegration({
  key: VIDEO_CAPTIONS_INTEGRATION,
  portal: 'website',
  label: 'Video captions',
  description: 'English and Hindi subtitles for Learnings and the app promo videos on duncit.com/apps.',
  default_enabled: true,
  lane: 'BATCH',
  legacy_provider: null,
  ephemeral: false,
  read_roles: CAPTION_STAFF_ROLES,
  onCompleted: onCaptionsTranscribed,
  onFailed: onCaptionsFailed,
});
