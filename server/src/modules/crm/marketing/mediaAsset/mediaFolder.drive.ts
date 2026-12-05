import { driveFile } from '@modules/ai/reel/reel.drive';
import { reelService } from '@modules/ai/reel/reel.service';
import { driveRequest } from '@modules/platform/googleDrive/googleDrive.client';
import { badField } from './mediaAsset.errors';

/**
 * A DRIVE library folder is a Google Drive folder read live through Duncit's
 * Drive account (the one Reel Studio and the Drive tools use). Nothing is
 * copied: the listing is Drive's, with the same signed preview links Reel
 * Studio shows. A sub-folder is listed only when it really sits inside the
 * linked folder, so a library reader cannot use a library folder to open any
 * other folder the Drive account happens to see.
 */

/** How many folders up a sub-folder may sit below the linked one. */
const MAX_HOPS = 10;

/** Refuses unless the id is a Drive folder the Duncit account can open. */
export async function assertDriveFolder(driveFolderId: string): Promise<void> {
  const entry = await driveFile(driveFolderId);
  if (entry?.kind !== 'FOLDER') throw badField('drive_url', 'That Google Drive link is not a folder.');
}

/** True when `childId` is `rootId` or sits somewhere below it. */
export async function isInsideDriveFolder(childId: string, rootId: string): Promise<boolean> {
  let current = childId;
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    if (current === rootId) return true;
    const file = await driveRequest<{ parents?: string[] }>(`/files/${encodeURIComponent(current)}`, {
      query: { fields: 'parents' },
      what: 'that folder',
    });
    const parent = file.parents?.[0];
    if (!parent) return false;
    current = parent;
  }
  return false;
}

/** The linked folder's listing, or one of its sub-folders'. */
export async function driveListing(rootId: string, subFolderId?: string | null) {
  const target = subFolderId?.trim() || rootId;
  if (target !== rootId && !(await isInsideDriveFolder(target, rootId))) {
    throw badField('drive_folder_id', 'That Google Drive folder is not inside this library folder.');
  }
  return reelService.driveFolder(target);
}
