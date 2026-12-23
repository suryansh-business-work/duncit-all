import { el, svg } from '../el';
import { place } from '../flow';
import { PAUSE, PLAY, STRIP_ICONS } from '../parts/glyphs';
import { picture } from '../parts/picture';
import { body, closeIfAllowed, heading, headingId } from '../parts/words';
import { safeUrl } from '../safe';
import type { Draw, Stage } from '../stage';
import { choice, text } from '../values';
import { prefersReducedMotion } from '../visitor';

/**
 * Website portal › Banners: the offer strip above the header (several stack)
 * and the plain or picture banner at the top, middle or bottom of a page.
 * The colours are the stylesheet's banner themes, never values of the banner.
 */

const THEMES = ['BRAND', 'SUNSET', 'ROYAL', 'OCEAN', 'FOREST', 'GOLD', 'MIDNIGHT', 'SITE'] as const;
const ANIMATIONS = ['NONE', 'MARQUEE', 'PULSE', 'SHINE', 'BOUNCE'] as const;
const SPEEDS = ['NORMAL', 'SLOW', 'FAST'] as const;
const DIRECTIONS = ['LEFT', 'RIGHT'] as const;

/** A link of a banner. Its own link counts as a press on the banner; the terms link as a look at the terms. */
function bannerLink(stage: Stage, label: string, key: 'link_url' | 'terms_url', className: string): HTMLAnchorElement | null {
  const href = safeUrl(stage.values[key]);
  if (!label || !href) return null;
  const anchor = el('a', { class: className, href, rel: href.startsWith('https:') ? 'noopener' : null }, label);
  stage.bag.on(anchor, 'click', () => (key === 'link_url' ? stage.press(href) : stage.interact()));
  return anchor;
}

function stripIcon(stage: Stage): SVGSVGElement | null {
  const path = STRIP_ICONS[text(stage.values, 'icon')];
  if (!path) return null;
  const icon = svg('0 0 24 24', path);
  icon.setAttribute('class', 'wx-offer-icon');
  return icon;
}

/** One run of the strip's words: the icon, the text (the link itself when it has no name of its own), its link, the terms. */
function run(stage: Stage, hidden: boolean): HTMLElement {
  const words = text(stage.values, 'text');
  const label = text(stage.values, 'link_label');
  const textLink = label ? null : bannerLink(stage, words, 'link_url', 'wx-offer-text wx-offer-textlink');
  const parts = [
    stripIcon(stage),
    textLink ?? el('span', { class: 'wx-offer-text', id: hidden ? null : headingId(stage) }, words),
    label ? bannerLink(stage, label, 'link_url', 'wx-offer-link') : null,
    bannerLink(stage, text(stage.values, 'terms_label'), 'terms_url', 'wx-offer-terms'),
  ];
  if (textLink && !hidden) textLink.id = headingId(stage);
  const root = el('div', { class: 'wx-offer-run', 'aria-hidden': hidden ? 'true' : null }, ...parts);
  // The copy that keeps a marquee seamless is never reached by a keyboard.
  if (hidden) for (const link of root.querySelectorAll('a')) link.setAttribute('tabindex', '-1');
  return root;
}

/** The button that stops a moving strip (WCAG 2.2.2). */
function pauseToggle(stage: Stage, root: HTMLElement): HTMLButtonElement {
  const { copy } = stage.settings;
  const button = el('button', { type: 'button', class: 'wx-offer-pause' });
  const show = (paused: boolean) => {
    root.toggleAttribute('data-wx-paused', paused);
    button.setAttribute('aria-pressed', String(paused));
    button.setAttribute('aria-label', paused ? copy.playMotion : copy.pauseMotion);
    button.replaceChildren(svg('0 0 24 24', paused ? PLAY : PAUSE));
  };
  show(false);
  stage.bag.on(button, 'click', () => show(!root.hasAttribute('data-wx-paused')));
  return button;
}

/** A thin, eye-catching line above the header. Several stack, the highest priority on top. */
export const offerStrip: Draw = (stage) => {
  const animation = prefersReducedMotion() ? 'NONE' : choice(stage.values, 'animation', ANIMATIONS);
  const marquee = animation === 'MARQUEE';
  const track = el('div', { class: 'wx-offer-track' }, run(stage, false), marquee ? run(stage, true) : null);
  const viewport = el('div', { class: 'wx-offer-viewport' }, track);
  const root = el(
    'section',
    {
      class: 'wx wx-offer',
      'aria-labelledby': headingId(stage),
      'data-wx-theme': choice(stage.values, 'theme', THEMES),
      'data-wx-animation': animation,
      'data-wx-speed': choice(stage.values, 'marquee_speed', SPEEDS),
      'data-wx-direction': choice(stage.values, 'marquee_direction', DIRECTIONS),
      'data-wx-track': text(stage.values, 'track_id'),
    },
    viewport,
    closeIfAllowed(stage),
  );
  // The pause button sits right after the moving text, before the close button.
  if (marquee) viewport.after(pauseToggle(stage, root));
  return place(stage, root);
};

/** A picture banner: the whole picture is the link when it has one. */
function pictureBanner(stage: Stage): HTMLElement | null {
  const href = safeUrl(stage.values.link_url);
  const art = picture(stage, { className: 'wx-page-art' });
  if (!art || !href) return art;
  const anchor = el('a', { class: 'wx-page-artlink', href, rel: href.startsWith('https:') ? 'noopener' : null }, art);
  stage.bag.on(anchor, 'click', () => stage.press(href));
  return anchor;
}

/** A plain or picture banner on any page, at the top, middle or bottom. */
export const pageBanner: Draw = (stage) => {
  const isPicture = choice(stage.values, 'style', ['PLAIN', 'IMAGE'] as const) === 'IMAGE';
  const content = isPicture
    ? pictureBanner(stage)
    : el('div', { class: 'wx-words' }, heading(stage, 'h2'), body(stage), bannerLink(stage, text(stage.values, 'link_label'), 'link_url', 'wx-btn'));
  if (!content) throw new Error('page banner has no picture');
  const root = el(
    'section',
    {
      class: `wx wx-page-banner${isPicture ? ' wx-page-banner-art' : ''}`,
      'aria-labelledby': isPicture ? null : headingId(stage),
      'aria-label': isPicture ? text(stage.values, 'image_alt') || null : null,
      'data-wx-theme': choice(stage.values, 'theme', THEMES),
      'data-wx-track': text(stage.values, 'track_id'),
    },
    content,
    closeIfAllowed(stage),
  );
  return place(stage, root);
};
