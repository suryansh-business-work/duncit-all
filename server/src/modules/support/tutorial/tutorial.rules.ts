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

async function assertVideoFile(link: string, settings: TutorialSettingsPub): Promise<void> {
  const ext = extensionOf(link);
  if (ext && !(settings.allowed_video_formats as string[]).includes(ext)) {
    refuse('video_url', `Video format not allowed (allowed: ${settings.allowed_video_formats.join(', ')})`);
  }
  const file = await MediaFileModel.findOne({ url: storedUrl(link) }).select('size_bytes width height').lean();
  if (!file) return;
  if (file.size_bytes > settings.max_video_mb * MB) {
    refuse('video_url', `The video is too large (max ${settings.max_video_mb} MB)`);
  }
  if (settings.require_vertical && file.width && file.height && file.width >= file.height) {
    refuse('video_url', 'The video must be vertical (taller than it is wide)');
  }
}

/**
 * `previousVideoUrl` is the link already saved on an edit: an untouched video is
 * never re-judged, so tightening a limit cannot lock an older learning's title.
 */
export async function assertTutorialRules(
  input: TutorialInput,
  settings: TutorialSettingsPub,
  previousVideoUrl = ''
): Promise<void> {
  if (settings.require_thumbnail && !input.thumbnail_url) refuse('thumbnail_url', 'Add a thumbnail');
  if (settings.require_description && !input.description) refuse('description', 'Add a description');
  if (input.video_url === previousVideoUrl) return;
  assertDuration(input.duration_sec ?? 0, settings);
  await assertVideoFile(input.video_url, settings);
}
