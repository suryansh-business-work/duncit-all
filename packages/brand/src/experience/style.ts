import { el } from './el';
import { STYLESHEET } from './stylesheet';
import { siteOnPrimary } from './surface';
import type { Disposer } from './types';

/**
 * Puts the stylesheet on the page. The ink for words on the site's own accent
 * is worked out here, because only the page knows what that accent is.
 */
export function installStyle(): Disposer {
  const ink = siteOnPrimary();
  const onPrimary = ink ? `:root{--wx-site-on-primary:${ink}}` : '';
  const style = el('style', { id: 'wx-style' });
  style.textContent = onPrimary + STYLESHEET;
  document.head.append(style);
  return () => style.remove();
}
