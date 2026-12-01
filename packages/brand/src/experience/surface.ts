import { onColor } from './color';
import { safeColor } from './safe';
import type { WxValues } from './types';
import { choice } from './values';

const THEMES = ['SITE', 'LIGHT', 'DARK', 'BRAND', 'CUSTOM'] as const;

function wearCustom(root: HTMLElement, values: WxValues): void {
  const surface = safeColor(values.background_color);
  const ink = safeColor(values.text_color);
  if (!surface || !ink) return;
  const button = safeColor(values.button_color) ?? ink;
  root.style.setProperty('--wx-bg', surface);
  root.style.setProperty('--wx-ink', ink);
  root.style.setProperty('--wx-soft', ink);
  root.style.setProperty('--wx-btn', button);
  root.style.setProperty('--wx-btn-ink', onColor(button));
}

/**
 * Dresses a component in its theme. The colours themselves are in the
 * stylesheet; only a campaign's own colours are written on the element.
 * `large` says that every word on it is heading size, which is the one case
 * white can be read on the bright brand red.
 */
export function wear(root: HTMLElement, values: WxValues, large = false): void {
  const theme = choice(values, 'theme', THEMES);
  root.dataset.wxTheme = theme === 'BRAND' && large ? 'BRAND_LARGE' : theme;
  if (theme === 'CUSTOM') wearCustom(root, values);
}

/** The ink for words on the website's own accent, worked out from what the site defines. */
export function siteOnPrimary(): string | null {
  const primary = safeColor(globalThis.getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());
  return primary ? onColor(primary) : null;
}
