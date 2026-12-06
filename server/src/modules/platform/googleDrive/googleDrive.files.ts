import type { ReelMediaLinks } from '@modules/ai/reel/reel.media';
import { FOLDER_MIME } from './googleDrive.client';

/**
 * A Drive file as the manager reports it, and the Drive search words for each
 * kind. Pure: no network, so every rule here is tested on its own.
 */

export const DRIVE_KINDS = [
  'FOLDER',
  'VIDEO',
  'IMAGE',
  'AUDIO',
  'PDF',
  'DOCUMENT',
  'SPREADSHEET',
  'PRESENTATION',
  'OTHER',
] as const;
export type DriveKind = (typeof DRIVE_KINDS)[number];

const NATIVE_PREFIX = 'application/vnd.google-apps.';
const NATIVE_KINDS: Record<string, DriveKind> = {
  [FOLDER_MIME]: 'FOLDER',
  [`${NATIVE_PREFIX}document`]: 'DOCUMENT',
  [`${NATIVE_PREFIX}spreadsheet`]: 'SPREADSHEET',
  [`${NATIVE_PREFIX}presentation`]: 'PRESENTATION',
};
const MEDIA_PREFIXES: readonly [string, DriveKind][] = [
  ['video/', 'VIDEO'],
  ['image/', 'IMAGE'],
  ['audio/', 'AUDIO'],
];

export function kindOf(mimeType: string): DriveKind {
  if (NATIVE_KINDS[mimeType]) return NATIVE_KINDS[mimeType];
  if (mimeType === 'application/pdf') return 'PDF';
  return MEDIA_PREFIXES.find(([prefix]) => mimeType.startsWith(prefix))?.[1] ?? 'OTHER';
}

export type SearchableKind = Exclude<DriveKind, 'OTHER'>;

/** The Drive query clause that finds each kind. OTHER cannot be searched for. */
export const KIND_CLAUSES: Record<SearchableKind, string> = {
  FOLDER: `mimeType = '${FOLDER_MIME}'`,
  VIDEO: "mimeType contains 'video/'",
  IMAGE: "mimeType contains 'image/'",
  AUDIO: "mimeType contains 'audio/'",
  PDF: "mimeType = 'application/pdf'",
  DOCUMENT: `mimeType = '${NATIVE_PREFIX}document'`,
  SPREADSHEET: `mimeType = '${NATIVE_PREFIX}spreadsheet'`,
  PRESENTATION: `mimeType = '${NATIVE_PREFIX}presentation'`,
};

/** Text inside a Drive query string: backslashes and quotes escaped. */
export const quoteQuery = (value: string): string => value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");

export const FILE_FIELDS = [
  'id,name,mimeType,description,size,md5Checksum,createdTime,modifiedTime,parents,webViewLink,starred,trashed,shared,driveId',
  'owners(emailAddress)',
  'capabilities(canEdit,canRename,canShare,canTrash,canMoveItemWithinDrive,canCopy,canDownload)',
  'videoMediaMetadata(durationMillis,width,height)',
  'imageMediaMetadata(width,height)',
].join(',');

interface Capabilities {
  canEdit?: boolean;
  canRename?: boolean;
  canShare?: boolean;
  canTrash?: boolean;
  canMoveItemWithinDrive?: boolean;
  canCopy?: boolean;
  canDownload?: boolean;
}

/** Google's own answer for one file, as far as FILE_FIELDS asks for it. */
export interface RawDriveFile {
  id?: string;
  name?: string;
  mimeType?: string;
  description?: string;
  size?: string;
  md5Checksum?: string;
  createdTime?: string;
  modifiedTime?: string;
  parents?: string[];
  webViewLink?: string;
  starred?: boolean;
  trashed?: boolean;
  shared?: boolean;
  driveId?: string;
  owners?: { emailAddress?: string }[];
  capabilities?: Capabilities;
  videoMediaMetadata?: { durationMillis?: string; width?: number; height?: number };
  imageMediaMetadata?: { width?: number; height?: number };
}

export interface DriveFile {
  id: string;
  name: string;
  mime_type: string;
  kind: DriveKind;
  description: string;
  size_bytes: number;
  created_at: string;
  modified_at: string;
  parent_ids: string[];
  web_view_link: string;
  download_url: string;
  /** A preview frame (videos and pictures), signed like download_url; '' for everything else. */
  thumbnail_url: string;
  /** Drive's MD5 of the bytes; '' for folders and Google Docs, Sheets and Slides. Equal sums mean identical files. */
  md5_checksum: string;
  starred: boolean;
  trashed: boolean;
  shared: boolean;
  shared_drive_id: string;
  owners: string[];
  can_edit: boolean;
  can_rename: boolean;
  can_share: boolean;
  can_trash: boolean;
  can_move: boolean;
  can_copy: boolean;
  can_download: boolean;
  duration_ms: number;
  width: number;
  height: number;
}

/**
 * A file with nothing to download — a folder, or a Google Doc, Sheet or Slides
 * file, which exists only inside Google's own editors.
 */
const hasNoBytes = (mimeType: string): boolean => mimeType.startsWith(NATIVE_PREFIX);

/** Drive makes a preview frame for videos and pictures. */
const hasPreview = (mimeType: string): boolean => mimeType.startsWith('video/') || mimeType.startsWith('image/');

export function toDriveFile(raw: RawDriveFile, links: ReelMediaLinks): DriveFile {
  const id = raw.id ?? '';
  const mime_type = raw.mimeType ?? '';
  const can = raw.capabilities ?? {};
  const media = raw.videoMediaMetadata ?? raw.imageMediaMetadata ?? {};
  const downloadable = Boolean(id) && can.canDownload !== false && !hasNoBytes(mime_type);
  return {
    id,
    name: raw.name ?? '',
    mime_type,
    kind: kindOf(mime_type),
    description: raw.description ?? '',
    size_bytes: Number(raw.size) || 0,
    created_at: raw.createdTime ?? '',
    modified_at: raw.modifiedTime ?? '',
    parent_ids: raw.parents ?? [],
    web_view_link: raw.webViewLink ?? '',
    download_url: downloadable ? links.media(id) : '',
    thumbnail_url: id && hasPreview(mime_type) ? links.thumbnail(id) : '',
    md5_checksum: raw.md5Checksum ?? '',
    starred: raw.starred === true,
    trashed: raw.trashed === true,
    shared: raw.shared === true,
    shared_drive_id: raw.driveId ?? '',
    owners: (raw.owners ?? []).flatMap((owner) => (owner.emailAddress ? [owner.emailAddress] : [])),
    can_edit: can.canEdit === true,
    can_rename: can.canRename === true,
    can_share: can.canShare === true,
    can_trash: can.canTrash === true,
    can_move: can.canMoveItemWithinDrive === true,
    can_copy: can.canCopy === true,
    can_download: can.canDownload === true,
    duration_ms: Number(raw.videoMediaMetadata?.durationMillis) || 0,
    width: Number(media.width) || 0,
    height: Number(media.height) || 0,
  };
}
