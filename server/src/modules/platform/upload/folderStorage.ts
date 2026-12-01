import { mediaRoot } from './mediaFolders';
import type { UploadStorage } from './mediaStore';

/**
 * Which store a feature folder's files go to, when its owner lets an admin
 * choose. The feature registers the folder with a reader of its own setting, so
 * the choice is made on the server for every file that lands there — the first
 * upload and the compressed copy alike — and no client can ask for another.
 */

type StorageReader = () => Promise<UploadStorage>;

const readers = new Map<string, StorageReader>();

/** `folder` is the feature path under the environment root, e.g. `support/tutorials`. */
export function registerFolderStorage(folder: string, read: StorageReader): void {
  readers.set(folder, read);
}

/** The store chosen for a RESOLVED folder, or undefined when nothing owns it. */
export async function storageForFolder(resolvedFolder: string): Promise<UploadStorage | undefined> {
  const prefix = `${mediaRoot()}/`;
  if (!resolvedFolder.startsWith(prefix)) return undefined;
  return await readers.get(resolvedFolder.slice(prefix.length))?.();
}
