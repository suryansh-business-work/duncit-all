/** Share a link with the device's share sheet, or copy it where there is none. */
import { toast } from './toast';

export interface ShareCopy {
  linkCopied: string;
  shareFailed: string;
}

/** True once the link went somewhere (shared, or copied); false when the visitor backed out or it failed. */
export async function shareLink(url: string, title: string, copy: ShareCopy): Promise<boolean> {
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, url });
      return true;
    }
    await navigator.clipboard.writeText(url);
    toast(copy.linkCopied);
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false;
    console.warn('share failed', error);
    toast(copy.shareFailed);
    return false;
  }
}
