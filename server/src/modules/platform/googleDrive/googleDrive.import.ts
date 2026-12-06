import { driveFile, type DriveEntry } from '@modules/ai/reel/reel.drive';
import { mediaAssetService } from '@modules/crm/marketing/mediaAsset/mediaAsset.service';
import { MEDIA_LIMITS, isImageKind, type MediaAssetKind } from '@modules/crm/marketing/mediaAsset/mediaAsset.types';
import type { UploadRecordMeta } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { logs } from '@observability/log';
import { parseDriveItemId } from './googleDrive.client';
import type { DriveImportInput } from './googleDrive.inputs';

/**
 * Drive files copied into the Marketing Media Library, a few at a time. Each
 * file goes through the library's own add (mediaAssetService.add): the same
 * checks, the same store choice and byte caps, streamed through a temp file.
 * One file failing never stops the others; each answer says what happened.
 */

export interface ImportOutcome {
  file_id: string;
  name: string;
  ok: boolean;
  asset_id: string;
  error: string;
}

/** The library kind a Drive file goes in as: the one asked for, else its own family (a picture is a PHOTO). */
export function libraryKindOf(entry: DriveEntry, wanted?: MediaAssetKind | null): MediaAssetKind | null {
  if (entry.kind === 'VIDEO') return 'VIDEO';
  if (entry.kind === 'AUDIO') return 'AUDIO';
  if (entry.kind !== 'IMAGE') return null;
  return wanted && isImageKind(wanted) ? wanted : 'PHOTO';
}

const failed = (file_id: string, name: string, error: string): ImportOutcome => ({ file_id, name, ok: false, asset_id: '', error });

async function importOne(ref: string, input: DriveImportInput, actor: { id: string }, meta: UploadRecordMeta): Promise<ImportOutcome> {
  const id = parseDriveItemId(ref);
  if (!id) return failed(ref, '', 'That is not a Google Drive link or id.');
  try {
    const entry = await driveFile(id);
    if (!entry) return failed(id, '', 'That Google Drive file was not found.');
    const kind = libraryKindOf(entry, input.kind);
    if (!kind) return failed(id, entry.name, 'Only pictures, videos and sound files can go in the Media Library.');
    const asset = await mediaAssetService.add(
      {
        url: `https://drive.google.com/file/d/${id}/view`,
        name: entry.name.slice(0, MEDIA_LIMITS.name).trim() || id,
        kind,
        folder_id: input.folder_id ?? null,
        storage: input.storage ?? undefined,
      },
      actor,
      meta
    );
    return { file_id: id, name: entry.name, ok: true, asset_id: asset.id, error: '' };
  } catch (error) {
    return failed(id, '', error instanceof Error ? error.message : String(error));
  }
}

/** One after another on purpose: each can be a large video, and the library store should take them one at a time. */
export async function importToMediaLibrary(input: DriveImportInput, actor: { id: string }, meta: UploadRecordMeta): Promise<ImportOutcome[]> {
  const outcomes: ImportOutcome[] = [];
  for (const ref of input.files) outcomes.push(await importOne(ref, input, actor, meta));
  logs.server.info('google-drive', 'import-media-library', { files: outcomes.length, imported: outcomes.filter((o) => o.ok).length, by: actor.id });
  return outcomes;
}
