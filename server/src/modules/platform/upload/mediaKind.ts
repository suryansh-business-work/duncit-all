/**
 * What a stored file is, read from its name and the type it was sent as.
 *
 * The multipart body of an upload carries no reliable content type — React
 * Native sends `application/octet-stream` for half the pickers — so the
 * extension is what there is to go on, and the type is only trusted when it
 * names something more specific.
 */

export const MEDIA_KINDS = ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'ARCHIVE', 'OTHER'] as const;
export type MediaKindName = (typeof MEDIA_KINDS)[number];

/** File extension (lower-case, no dot) → the type it is served as. */
const MIME_BY_EXT: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  '3gp': 'video/3gpp',
  mpeg: 'video/mpeg',
  mpg: 'video/mpeg',
  ts: 'video/mp2t',
  flv: 'video/x-flv',
  wmv: 'video/x-ms-wmv',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  gz: 'application/gzip',
  tar: 'application/x-tar',
  '7z': 'application/x-7z-compressed',
  rar: 'application/vnd.rar',
  apk: 'application/vnd.android.package-archive',
  aab: 'application/octet-stream',
  ipa: 'application/octet-stream',
};

/** The type → the extension a file of it is stored with, for a name that has none. */
const EXT_BY_MIME: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(MIME_BY_EXT)
    .filter(([ext]) => !['jpeg', 'mpg', 'ipa', 'aab'].includes(ext))
    .map(([ext, mime]) => [mime, ext])
);

const ARCHIVE_EXT = new Set(['zip', 'gz', 'tar', '7z', 'rar', 'apk', 'aab', 'ipa']);
const DOCUMENT_MIME = /^(application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.ms-(excel|powerpoint))|text\/(plain|csv))$/i;
const ARCHIVE_MIME = /^application\/(zip|gzip|x-tar|x-7z-compressed|vnd\.rar|vnd\.android\.package-archive)$/i;

/** The extension of a file name, lower-case without the dot; '' when it has none. */
export function extensionOf(fileName: string): string {
  return (/\.([a-z\d]{1,5})$/i.exec(fileName || '')?.[1] ?? '').toLowerCase();
}

/** The type a file of this name is served as; '' when the extension names none. */
export function mimeFromFileName(fileName: string): string {
  return MIME_BY_EXT[extensionOf(fileName)] ?? '';
}

/** The extension to store a file of this type with; '' when the type is unknown. */
export function extensionForMime(mimeType: string): string {
  const bare = (mimeType || '').split(';')[0].trim().toLowerCase();
  return EXT_BY_MIME[bare] ?? '';
}

/** The type worth recording: the specific one sent, else the one the name implies. */
export function recordedMimeType(mimeType: string | null | undefined, fileName: string): string {
  const sent = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (sent && sent !== 'application/octet-stream') return sent;
  return mimeFromFileName(fileName) || sent || 'application/octet-stream';
}

/** Which of the six kinds a file is. */
export function mediaKindOf(mimeType: string, fileName: string): MediaKindName {
  const mime = recordedMimeType(mimeType, fileName);
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('video/')) return 'VIDEO';
  if (mime.startsWith('audio/')) return 'AUDIO';
  if (DOCUMENT_MIME.test(mime)) return 'DOCUMENT';
  if (ARCHIVE_MIME.test(mime) || ARCHIVE_EXT.has(extensionOf(fileName))) return 'ARCHIVE';
  return 'OTHER';
}
