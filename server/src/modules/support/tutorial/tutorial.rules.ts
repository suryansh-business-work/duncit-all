import { GraphQLError } from 'graphql';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import type { TutorialInput } from './tutorial.validator';
import type { TutorialSettingsPub } from './tutorialSettings.service';

/**
 * Support's own validations (Learnings › Settings), applied on top of the fixed
 * ones in tutorial.validator. The portal checks the same numbers before the
 * upload; this is the gate, and it is what an MCP call meets too.
 */

const MB = 1024 * 1024;

const refuse = (field: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
};

/** The file extension of a link's path, lower-cased; '' when it has none. */
export function extensionOf(link: string): string {
  const name = new URL(link).pathname.split('/').pop() ?? '';
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** The link without its query — what `media_files` recorded the upload under. */
const storedUrl = (link: string) => link.split('?')[0];

/** What `media_files` recorded for the upload behind a link; null for a file stored elsewhere. */
export const storedFile = (link: string) =>
  MediaFileModel.findOne({ url: storedUrl(link) }).select('size_bytes width height').lean();

function assertDuration(seconds: number, settings: TutorialSettingsPub): void {
  // Zero is "not read": the browser could not tell, so there is nothing to check.
  if (seconds <= 0) return;
  if (seconds < settings.min_duration_sec) {
    refuse('duration_sec', `The video is too short (at least ${settings.min_duration_sec} seconds)`);
  }
  if (seconds > settings.max_duration_sec) {
    refuse('duration_sec', `The video is too long (at most ${settings.max_duration_sec} seconds)`);
  }
}

/** `field` is where a refusal points: the video itself, or its versions in other languages. */
async function assertVideoFile(link: string, settings: TutorialSettingsPub, field = 'video_url'): Promise<void> {
  const ext = extensionOf(link);
  if (ext && !(settings.allowed_video_formats as string[]).includes(ext)) {
    refuse(field, `Video format not allowed (allowed: ${settings.allowed_video_formats.join(', ')})`);
  }
  const file = await storedFile(link);
  if (!file) return;
  if (file.size_bytes > settings.max_video_mb * MB) {
    refuse(field, `The video is too large (max ${settings.max_video_mb} MB)`);
  }
  if (settings.require_vertical && file.width && file.height && file.width >= file.height) {
    refuse(field, 'The video must be vertical (taller than it is wide)');
  }
}

/**
 * The other languages are the same recording: the player changes the language at
 * the playhead and the subtitles are timed to the first one, so each must be as
 * long as it. Mirrors TUTORIAL_AUDIO_MAX_DRIFT_SEC in @duncit/utils.
 */
export const AUDIO_VERSION_MAX_DRIFT_SEC = 2;

async function assertAudioVersions(input: TutorialInput, settings: TutorialSettingsPub, previous: readonly string[]): Promise<void> {
  const main = input.duration_sec ?? 0;
  for (const version of input.audio_versions ?? []) {
    if (version.language === input.language) {
      refuse('audio_versions', 'The other language must differ from the language of the video');
    }
    const length = version.duration_sec ?? 0;
    if (main > 0 && length > 0 && Math.abs(main - length) > AUDIO_VERSION_MAX_DRIFT_SEC) {
      refuse('audio_versions', `The other language must be the same video, within ${AUDIO_VERSION_MAX_DRIFT_SEC} seconds of its length`);
    }
    if (!previous.includes(version.video_url)) await assertVideoFile(version.video_url, settings, 'audio_versions');
  }
}

/**
 * `previous` holds the links already saved on an edit: an untouched video is
 * never re-judged, so tightening a limit cannot lock an older learning's title.
 */
export async function assertTutorialRules(
  input: TutorialInput,
  settings: TutorialSettingsPub,
  previous: readonly string[] = []
): Promise<void> {
  if (settings.require_thumbnail && !input.thumbnail_url) refuse('thumbnail_url', 'Add a thumbnail');
  if (settings.require_description && !input.description) refuse('description', 'Add a description');
  await assertAudioVersions(input, settings, previous);
  if (previous.includes(input.video_url)) return;
  assertDuration(input.duration_sec ?? 0, settings);
  await assertVideoFile(input.video_url, settings);
}
