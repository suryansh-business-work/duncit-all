import { drawMarks, withDrawing } from '../drawing-loader';
import { el, svg } from '../el';
import { place } from '../flow';
import { picture } from '../parts/picture';
import { safeColor, safeMedia } from '../safe';
import { anchorOf, type Draw, type Stage } from '../stage';
import { wear } from '../surface';
import { choice, text, texts } from '../values';
import { prefersReducedMotion } from '../visitor';
import { currentHero } from './hero';

/** Decoration is behind or around the page: no screen reader meets it and no press lands on it. */
const decoration = (className: string, attributes: Readonly<Record<string, string>> = {}): HTMLElement =>
  el('div', { class: `wx-decor ${className}`, 'aria-hidden': 'true', ...attributes });

function hang(stage: Stage, host: HTMLElement | null, root: HTMLElement): HTMLElement {
  if (!host) throw new Error(stage.item.placement);
  host.append(stage.bag.node(root));
  return root;
}

const over = (stage: Stage, root: HTMLElement): HTMLElement => hang(stage, document.body, root);

function canvasIn(root: HTMLElement): HTMLCanvasElement {
  const canvas = el('canvas', { class: 'wx-canvas' });
  root.append(canvas);
  return canvas;
}

/** Lights, bunting or marigolds under the header. */
export const headerGarland: Draw = (stage) => {
  const root = hang(stage, anchorOf('HEADER'), decoration('wx-garland', { 'data-wx-garland': text(stage.values, 'garland_style') }));
  withDrawing(stage, ({ garland }) => stage.bag.add(garland(canvasIn(root), stage.values)));
  return root;
};

const SIDES = ['BOTH', 'LEFT', 'RIGHT'] as const;

/** A picture at the sides of the header, behind its links. */
export const headerArtwork: Draw = (stage) => {
  const root = decoration('wx-header-art', { 'data-wx-side': choice(stage.values, 'side', SIDES) });
  for (const side of ['left', 'right']) {
    const art = picture(stage, { className: `wx-header-art-${side}`, decorative: true });
    if (!art) throw new Error('image_desktop');
    root.append(art);
  }
  return hang(stage, anchorOf('HEADER'), root);
};

const WASHES = ['GLOW_TOP', 'VIGNETTE', 'FOG'] as const;

/** A soft wash or a picture behind the page. */
export const background: Draw = (stage) => {
  const root = decoration('wx-background', { 'data-wx-wash': choice(stage.values, 'overlay_style', WASHES) });
  const color = safeColor(stage.values.overlay_color);
  if (color) root.style.setProperty('--wx-wash', color);
  const art = picture(stage, { className: 'wx-background-art', decorative: true });
  if (art) root.append(art);
  return over(stage, root);
};

/** A picture along the top edge of the footer. */
export const footerDecoration: Draw = (stage) => {
  const art = picture(stage, { className: 'wx-footer-art-picture', decorative: true });
  if (!art) throw new Error('image_desktop');
  const root = decoration('wx-footer-art');
  root.append(art);
  return place(stage, root);
};

/** A picture in the corners of the screen. */
export const cornerDecoration: Draw = (stage) => {
  const src = safeMedia(stage.values.image_desktop);
  if (!src) throw new Error('image_desktop');
  const root = decoration('wx-corners');
  for (const corner of texts(stage.values, 'corners')) root.append(el('img', { class: 'wx-corner', src, alt: '', loading: 'lazy', 'data-wx-corner': corner }));
  return over(stage, root);
};

/** One burst as the page opens. Nothing at all for a visitor who asked for less motion. */
export const confetti: Draw = (stage) => {
  const root = over(stage, decoration('wx-sky wx-confetti'));
  if (!prefersReducedMotion()) withDrawing(stage, ({ burst }) => burst(canvasIn(root), stage.values, stage.bag));
  return root;
};

const PAUSE = { d: 'M7 5h4v14H7zM13 5h4v14h-4z', fill: 'currentColor' };
const PLAY = { d: 'M8 5v14l11-7z', fill: 'currentColor' };

/** The button that stops what keeps moving (WCAG 2.2.2). */
function pauseButton(stage: Stage, onToggle: (paused: boolean) => void): HTMLButtonElement {
  const { copy } = stage.settings;
  let paused = false;
  const button = el('button', { type: 'button', class: 'wx-pause' });
  const show = () => {
    button.setAttribute('aria-label', paused ? copy.playMotion : copy.pauseMotion);
    button.replaceChildren(svg('0 0 24 24', paused ? PLAY : PAUSE));
  };
  stage.bag.on(button, 'click', () => {
    paused = !paused;
    show();
    stage.interact();
    onToggle(paused);
  });
  show();
  return button;
}

/** Marks that drift over the page. Still for a visitor who asked for less motion, and pausable for everybody else. */
export const floatingElements: Draw = (stage) => {
  const root = over(stage, decoration('wx-sky'));
  const still = prefersReducedMotion();
  withDrawing(stage, ({ swarm }) => {
    const canvas = canvasIn(root);
    let since = globalThis.performance.now();
    let at = 0;
    let stop = swarm(canvas, stage.values, { still, at });
    stage.bag.add(() => stop());
    if (still) return;
    const toggle = (paused: boolean) => {
      const now = globalThis.performance.now();
      if (paused) at += (now - since) / 1000;
      since = now;
      stop();
      stop = swarm(canvas, stage.values, { still: paused, at });
    };
    document.body.append(stage.bag.node(pauseButton(stage, toggle)));
  });
  return root;
};

const ICONS = 9;

/** A still row of small festive marks, on the opening banner or above the footer. */
export const festiveIcons: Draw = (stage) => {
  const holders = Array.from({ length: ICONS }, () => el('span', { class: 'wx-icon' }));
  const root = decoration('wx-icons', { 'data-wx-place': stage.item.placement });
  root.append(...holders);
  drawMarks(stage, holders);
  return stage.item.placement === 'HERO' ? hang(stage, currentHero(), root) : place(stage, root);
};

/** A picture over the opening banner, behind its words. */
export const heroArtwork: Draw = (stage) => {
  const art = picture(stage, { className: 'wx-hero-art-picture', decorative: true, eager: true });
  if (!art) throw new Error('image_desktop');
  const root = decoration('wx-hero-art');
  root.append(art);
  return hang(stage, currentHero(), root);
};

/** A small label at the logo. It is words, so it is read out; it still takes no press. */
export const occasionBadge: Draw = (stage) => {
  const root = el('span', { class: 'wx wx-logo-badge' }, text(stage.values, 'badge'));
  wear(root, stage.values);
  return hang(stage, anchorOf('HEADER'), root);
};
