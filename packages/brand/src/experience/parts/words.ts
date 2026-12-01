import { el, svg } from '../el';
import { safeUrl } from '../safe';
import type { Stage } from '../stage';
import { text } from '../values';

/** The id of a component's heading, which names its region or dialog. */
export const headingId = (stage: Stage): string => stage.id('heading');

/** A line of text in its own element; null when there is nothing to say. */
export function line(stage: Stage, key: string, tag: 'p' | 'span', className: string): HTMLElement | null {
  const words = text(stage.values, key);
  return words ? el(tag, { class: className }, words) : null;
}

export const eyebrow = (stage: Stage): HTMLElement | null => line(stage, 'eyebrow', 'p', 'wx-eyebrow');
export const body = (stage: Stage): HTMLElement | null => line(stage, 'body', 'p', 'wx-body');
export const badge = (stage: Stage): HTMLElement | null => line(stage, 'badge', 'span', 'wx-badge');

export const heading = (stage: Stage, tag: 'h1' | 'h2' | 'p'): HTMLElement =>
  el(tag, { class: 'wx-heading', id: headingId(stage) }, text(stage.values, 'heading'));

/** Opens in the same tab; another website learns nothing about this page. */
export function link(stage: Stage, label: string, href: string, className: string): HTMLAnchorElement {
  const anchor = el('a', { class: className, href, rel: href.startsWith('https:') ? 'noopener' : null }, label);
  stage.bag.on(anchor, 'click', () => stage.press(href));
  return anchor;
}

/** One of a component's two buttons; null without words, or without an address that is safe to open. */
export function button(stage: Stage, which: 'cta' | 'secondary_cta', className: string): HTMLAnchorElement | null {
  const label = text(stage.values, `${which}_label`);
  const href = safeUrl(stage.values[`${which}_url`]);
  return label && href ? link(stage, label, href, className) : null;
}

/** The buttons of a banner, a card or a page. */
export function buttons(stage: Stage): HTMLElement | null {
  const first = button(stage, 'cta', 'wx-btn');
  const second = button(stage, 'secondary_cta', 'wx-btn wx-btn-quiet');
  return first || second ? el('div', { class: 'wx-buttons' }, first, second) : null;
}

const CROSS = { d: 'M6 6l12 12M18 6L6 18', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' };

/** The cross that closes a component. */
export function closeButton(stage: Stage): HTMLButtonElement {
  const cross = el('button', { type: 'button', class: 'wx-close', 'aria-label': stage.settings.copy.close }, svg('0 0 24 24', CROSS));
  stage.bag.on(cross, 'click', () => stage.close());
  return cross;
}

/** The cross, for a component the visitor may close. */
export const closeIfAllowed = (stage: Stage): HTMLButtonElement | null => (stage.item.dismissible ? closeButton(stage) : null);
