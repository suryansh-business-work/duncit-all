import { GraphQLError } from 'graphql';
import { IMAGEKIT_MAX_BYTES } from './uploadLimits';
import { isPrivateUploadFolder } from './uploadFolder';
import { VPS_FILE_ID_PREFIX, VPS_PRIVATE_FILE_ID_PREFIX } from './vpsMediaStore';

/**
 * Which store a file goes to.
 *
 *  - AUTO (the default, and what every app and console has always had):
 *    ImageKit, where the CDN and the transformations are the point, for
 *    everything it accepts; the VPS media store for a file over its 20 MiB
 *    account ceiling, which ImageKit would refuse outright.
 *  - VPS: the VPS media store, whatever the size. ImageKit is never called.
 *  - IMAGEKIT: ImageKit, refused over its ceiling rather than moved elsewhere.
 *
 * A file in a private folder (payment evidence, bank proof) left on AUTO is
 * refused over the ceiling: the features that own those folders open them only
 * through ImageKit's signed links.
 */

export const MEDIA_STORES = ['IMAGEKIT', 'VPS'] as const;
export type MediaStoreName = (typeof MEDIA_STORES)[number];

/** What a caller may ask for. */
export const UPLOAD_STORAGES = ['AUTO', 'VPS', 'IMAGEKIT'] as const;
export type UploadStorage = (typeof UPLOAD_STORAGES)[number];

/** PUBLIC: opens for anyone with the link. PRIVATE: only through a short-lived signed link. */
export const MEDIA_VISIBILITIES = ['PUBLIC', 'PRIVATE'] as const;
export type MediaVisibility = (typeof MEDIA_VISIBILITIES)[number];

/** The store for a file of `bytes` going into the RESOLVED `folder`. */
export function chooseMediaStore(
  bytes: number,
  folder: string | null | undefined,
  storage: UploadStorage = 'AUTO'
): MediaStoreName {
  if (storage === 'VPS') return 'VPS';
  if (bytes <= IMAGEKIT_MAX_BYTES) return 'IMAGEKIT';
  if (storage === 'IMAGEKIT') {
    throw new GraphQLError('storage: ImageKit takes files up to 20 MB. Choose VPS or AUTO for this file.', {
      extensions: { code: 'BAD_USER_INPUT', field: 'storage' },
    });
  }
  if (isPrivateUploadFolder(folder)) {
    throw new GraphQLError('File is too large for private storage (max 20 MB)', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return 'VPS';
}

/** A file in a private folder is private whatever was asked for. */
export const effectiveVisibility = (
  folder: string | null | undefined,
  asked: MediaVisibility = 'PUBLIC'
): MediaVisibility => (isPrivateUploadFolder(folder) ? 'PRIVATE' : asked);

/** The store a file id belongs to: `vps:<name>` / `vps-private:<name>` is the VPS, anything else ImageKit. */
export function mediaStoreOf(fileId: string | null | undefined): MediaStoreName {
  const id = fileId ?? '';
  return id.startsWith(VPS_FILE_ID_PREFIX) || id.startsWith(VPS_PRIVATE_FILE_ID_PREFIX) ? 'VPS' : 'IMAGEKIT';
}
