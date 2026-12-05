import type { ReelDriveEntry } from '../reels/types';
import type { MediaAssetKind } from './queries';

/** The link the Media Library copies a Google Drive file from. */
export const driveFileLink = (fileId: string): string => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;

/** The kind a Drive file starts as: a clip a video, a sound a sound file, a picture a photo (the person can change it). */
export const kindOfDriveEntry = (entry: Pick<ReelDriveEntry, 'kind'>): MediaAssetKind => {
  if (entry.kind === 'VIDEO') return 'VIDEO';
  if (entry.kind === 'AUDIO') return 'AUDIO';
  return 'PHOTO';
};
