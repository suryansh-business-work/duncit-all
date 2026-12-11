import { URL_SLUG } from '@duncit/regex';

/** How long a link's own path may be. The server holds the same limits (shortLink.codes.ts). */
export const CUSTOM_PATH_MIN = 3;
export const CUSTOM_PATH_MAX = 40;

/** A path as it is stored and checked: trimmed and lowercase. */
export const normaliseCustomPath = (raw: string): string => raw.trim().toLowerCase();

/** Whether a normalised path has the shape the server accepts (`diwali-sale`). */
export function isCustomPath(path: string): boolean {
  return path.length >= CUSTOM_PATH_MIN && path.length <= CUSTOM_PATH_MAX && URL_SLUG.test(path);
}
