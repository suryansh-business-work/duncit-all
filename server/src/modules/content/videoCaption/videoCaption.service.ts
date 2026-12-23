import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isTrustedMediaUrl } from '@utils/url';
import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import type { TutorialLanguage } from '@modules/support/tutorial/tutorial.model';
import type { VideoCaptionCue, VideoCaptionOwner } from './videoCaption.model';
import { captionOwner, captionSourceId } from './videoCaption.owner';
import { canWatchStaffPortal } from '@modules/support/tutorial/tutorial.audience';
import { VIDEO_CAPTIONS_INTEGRATION } from './videoCaption.speech';
import { saveEditedTrack, tracksOf, writeAutoTracks, type CaptionKey } from './videoCaption.store';

export interface CaptionRequest {
  owner_kind: VideoCaptionOwner;
  owner_id: string;
  video_url: string;
  /** The language the video is spoken in. */
  spoken: TutorialLanguage;
  actorId: string;
  /** The portal's Regenerate: a person's corrections are replaced too. */
  overrideEdited?: boolean;
}

const UNTRUSTED = 'Only a video in the Duncit media store can be captioned.';

/**
 * Ask for a video's captions: both languages go PENDING and Speech Intelligence
 * transcribes the video (forced, so a video seen before is heard again rather
 * than answered from an old job that will not report back). A refused request
 * (switched off, no provider, a full queue) never fails the save that asked;
 * the reason is kept on the tracks instead.
 */
export async function requestVideoCaptions(request: CaptionRequest): Promise<void> {
  const { owner_kind, owner_id, video_url } = request;
  if (!video_url) return;
  const key: CaptionKey = { owner_kind, owner_id };
  const override = request.overrideEdited === true;
  try {
    // Nothing to do when both tracks are a person's words for this very video.
    if ((await writeAutoTracks(key, video_url, { status: 'PENDING' }, override)) === 0) return;
    if (!isTrustedMediaUrl(video_url)) {
      await writeAutoTracks(key, video_url, { status: 'FAILED', error: UNTRUSTED }, override);
      return;
    }
    await enqueueTranscription({
      integration: VIDEO_CAPTIONS_INTEGRATION,
      source_id: captionSourceId(owner_kind, owner_id),
      media: { kind: 'MEDIA_URL', value: video_url },
      requested_by: request.actorId,
      options: { task: 'TRANSCRIBE', language: request.spoken },
      force: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Captions could not be requested.';
    logs.server.warn('videoCaption', 'request', { error, owner: captionSourceId(owner_kind, owner_id), msg: 'Captions were not requested' });
    await writeAutoTracks(key, video_url, { status: 'FAILED', error: message }, override);
  }
}

const notFound = () => new GraphQLError('That video does not exist.', { extensions: { code: 'NOT_FOUND' } });
const noVideo = () => new GraphQLError('Add the video first.', { extensions: { code: 'BAD_USER_INPUT' } });

/** The owner with a video, or the refusal that says why not. */
async function ownerWithVideo(kind: VideoCaptionOwner, id: string) {
  const owner = await captionOwner(kind, id);
  if (!owner) throw notFound();
  if (!owner.video_url) throw noVideo();
  return owner;
}

export const videoCaptionService = {
  /**
   * Staff see every track as it is; anyone else only finished ones, of a public
   * video — or of a staff-only Learning when `roles` may watch its portal.
   */
  async tracks(kind: VideoCaptionOwner, id: string, staff: boolean, roles: readonly string[] = []) {
    const key = { owner_kind: kind, owner_id: id };
    if (staff) return tracksOf(key);
    const owner = await captionOwner(kind, id);
    const readable = !!owner && (owner.is_public || canWatchStaffPortal(owner.staff_portal, roles));
    return readable ? tracksOf(key, true) : [];
  },

  async save(kind: VideoCaptionOwner, id: string, language: TutorialLanguage, cues: VideoCaptionCue[]) {
    const owner = await ownerWithVideo(kind, id);
    return saveEditedTrack({ owner_kind: kind, owner_id: id }, language, owner.video_url, cues);
  },

  async regenerate(kind: VideoCaptionOwner, id: string, actorId: string) {
    const owner = await ownerWithVideo(kind, id);
    await requestVideoCaptions({ owner_kind: kind, owner_id: id, video_url: owner.video_url, spoken: owner.language, actorId, overrideEdited: true });
    return tracksOf({ owner_kind: kind, owner_id: id });
  },
};
