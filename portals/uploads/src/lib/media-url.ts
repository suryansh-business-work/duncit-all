/** The query an ImageKit URL takes to answer as a download rather than open. */
const IMAGEKIT_ATTACHMENT = 'ik-attachment';
/** The same for our own server and its VPS store. */
const OWN_ATTACHMENT = 'download';

/**
 * A file's link, made to download instead of opening in the tab. Each store has
 * its own switch for it; every other parameter (a signature) is kept.
 */
export function downloadUrl(url: string, store: string): string {
  try {
    const link = new URL(url);
    if (store === 'VPS') link.searchParams.set(OWN_ATTACHMENT, '1');
    else link.searchParams.set(IMAGEKIT_ATTACHMENT, 'true');
    return link.toString();
  } catch {
    return url;
  }
}
