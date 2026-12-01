import { el } from '../el';
import { safeMedia } from '../safe';
import type { Stage } from '../stage';
import { text } from '../values';

const PHONE = '(max-width: 767px)';

export interface PictureOptions {
  className: string;
  /** Fetched at once: only the opening banner, which is on screen already. */
  eager?: boolean;
  /** Decoration has no words of its own. */
  decorative?: boolean;
}

/** One image; null when its address is not safe. */
export function image(src: unknown, alt: string, className: string, eager = false): HTMLImageElement | null {
  const url = safeMedia(src);
  if (!url) return null;
  return el('img', { class: className, src: url, alt, loading: eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false' });
}

/** A component's picture, with the phone's own version where it has one. */
export function picture(stage: Stage, { className, eager = false, decorative = false }: PictureOptions): HTMLElement | null {
  const { values } = stage;
  const img = image(values.image_desktop, decorative ? '' : text(values, 'image_alt'), 'wx-img', eager);
  if (!img) return null;
  const phone = safeMedia(values.image_mobile);
  const source = phone ? el('source', { media: PHONE, srcset: phone }) : null;
  return el('picture', { class: className, 'aria-hidden': decorative ? 'true' : null }, source, img);
}
