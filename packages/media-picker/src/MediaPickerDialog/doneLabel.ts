import type { Translate } from '../i18n/useTranslation';

/** What one pick is called on the finishing button. */
export type PickNoun = 'image' | 'video' | 'document';

const USE_THIS: Record<PickNoun, string> = {
  image: 'media.picker.useThis',
  video: 'media.picker.useThisVideo',
  document: 'media.picker.uploadDocument',
};

/**
 * What a single pick is. The chosen file decides; before there is one, a picker
 * that takes only videos is asking for a video.
 */
export function pickNoun(picked: File | null, videoOnly: boolean): PickNoun {
  if (!picked) return videoOnly ? 'video' : 'image';
  if (picked.type === 'application/pdf') return 'document';
  return picked.type.startsWith('video/') ? 'video' : 'image';
}

/** What the finishing button says: the upload in flight, how many picks, or
 * — for a single pick — whether it is an image, a video or a document. */
export function doneLabel(
  t: Translate,
  { count, uploading, noun }: Readonly<{ count: number; uploading: boolean; noun: PickNoun }>,
): string {
  if (uploading) return t('media.picker.uploading');
  if (count > 1) return t('media.picker.useTheseCount', { vars: { count } });
  return t(USE_THIS[noun]);
}
