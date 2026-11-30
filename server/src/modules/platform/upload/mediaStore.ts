import { GraphQLError } from 'graphql';
import { IMAGEKIT_MAX_BYTES } from './uploadLimits';
import { isPrivateUploadFolder } from './uploadFolder';
import { VPS_FILE_ID_PREFIX } from './vpsMediaStore';

/**
 * Which store a file goes to. ImageKit, where the CDN and the transformations
 * are the point, for everything it accepts; the VPS media store for a file over
 * its 20 MiB account ceiling, which ImageKit would refuse outright.
 *
 * A private file (payment evidence, bank proof) never goes to the VPS: there it
 * would be a public link, and on ImageKit it is a private file opened only
 * through a short-lived signed URL. Over the ceiling it is refused instead.
 */

export const MEDIA_STORES = ['IMAGEKIT', 'VPS'] as const;
export type MediaStoreName = (typeof MEDIA_STORES)[number];

/** The store for a file of `bytes` going into the RESOLVED `folder`. */
export function chooseMediaStore(bytes: number, folder: string | null | undefined): MediaStoreName {
  if (bytes <= IMAGEKIT_MAX_BYTES) return 'IMAGEKIT';
  if (isPrivateUploadFolder(folder)) {
    throw new GraphQLError('File is too large for private storage (max 20 MB)', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return 'VPS';
}

/** The store a file id belongs to: `vps:<name>` is the VPS, anything else ImageKit. */
export const mediaStoreOf = (fileId: string | null | undefined): MediaStoreName =>
  (fileId ?? '').startsWith(VPS_FILE_ID_PREFIX) ? 'VPS' : 'IMAGEKIT';
