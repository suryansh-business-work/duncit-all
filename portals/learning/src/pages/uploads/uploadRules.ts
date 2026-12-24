import type { Translate } from '@duncit/shell';
import { formatBytes } from '@duncit/utils';

const MB = 1024 * 1024;

/** The part of the admin's Upload Settings this screen enforces; the server enforces the rest again. */
export interface VideoCaps {
  maxVideoBytes: number;
  allowedVideoFormats?: readonly string[];
}

/** An image caps for the thumbnail. */
export interface ImageCaps {
  maxImageBytes: number;
}

/** "mp4" from "Lesson.MP4"; '' for a name with no extension. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

const formatsOf = (caps: VideoCaps): string[] => (caps.allowedVideoFormats ?? []).map((format) => format.replace(/^\./, '').toLowerCase());

/** The size limit in whole megabytes, as the admin typed it. */
export const maxVideoMb = (caps: VideoCaps): number => Math.round(caps.maxVideoBytes / MB);

/** The line under the video button: the formats (when the admin listed them) and the size limit. */
export function videoHint(caps: VideoCaps, t: Translate): string {
  const formats = formatsOf(caps);
  const mb = maxVideoMb(caps);
  return formats.length > 0
    ? t('learning.uploads.videoHintAllowed', { vars: { formats: formats.join(', '), mb } })
    : t('learning.uploads.videoHintSize', { vars: { mb } });
}

/** What is wrong with a picked video, in words, or null: not a video, a format the admin did not allow, too big. */
export function videoFileProblem(file: Pick<File, 'name' | 'type' | 'size'>, caps: VideoCaps, t: Translate): string | null {
  const ext = extensionOf(file.name);
  const formats = formatsOf(caps);
  const wrongType = !file.type.startsWith('video/');
  const notListed = formats.length > 0 && !formats.includes(ext);
  if (wrongType || notListed) {
    const shown = formats.length > 0 ? formats.join(', ') : 'video';
    return t('learning.uploads.errFormat', { vars: { ext: ext || file.type || '?', formats: shown } });
  }
  if (file.size > caps.maxVideoBytes) {
    return t('learning.uploads.errSize', { vars: { size: formatBytes(file.size), mb: maxVideoMb(caps) } });
  }
  return null;
}

/** What is wrong with a picked thumbnail, or null: it must be an image, within the admin's image limit. */
export function imageFileProblem(file: Pick<File, 'type' | 'size'>, caps: ImageCaps, t: Translate): string | null {
  if (!file.type.startsWith('image/') || file.size > caps.maxImageBytes) {
    return t('learning.uploads.errImage', { vars: { mb: Math.round(caps.maxImageBytes / MB) } });
  }
  return null;
}

/** The ImageKit folder every training video, thumbnail and its files go into. */
export const UPLOAD_FOLDER = '/support/tutorials';
/** The Upload Settings surface that governs them. */
export const UPLOAD_SURFACE = 'PORTALS' as const;
/** The log page of this screen. */
export const UPLOADS_LOG_PAGE = 'LearningUploads';

/** A failure's message for the log: never the whole object, which may carry request details. */
export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
