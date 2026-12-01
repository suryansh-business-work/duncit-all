import { el } from '../el';
import { countdown } from '../parts/countdown';
import { picture } from '../parts/picture';
import { video } from '../parts/video';
import { badge, body, buttons, eyebrow, heading, headingId } from '../parts/words';
import { anchorOf, slotOf, type Draw, type Stage } from '../stage';
import { wear } from '../surface';
import { choice, text } from '../values';

const ALIGNS = ['LEFT', 'CENTER', 'RIGHT'] as const;
const IMAGE_POSITIONS = ['RIGHT', 'LEFT', 'TOP', 'BACKGROUND'] as const;

/** The site's own opening banner, inside its slot. */
const originalOf = (slot: HTMLElement): HTMLElement | null => slot.querySelector<HTMLElement>('[data-wx-original]');

interface Box {
  top: number;
  height: number;
}

/** The room the original takes. Its wrapper has no box of its own, so its children are measured. */
function boxOf(original: HTMLElement): Box {
  const boxes = [...original.children].map((child) => child.getBoundingClientRect());
  const top = Math.min(...boxes.map((box) => box.top));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  return Number.isFinite(top) ? { top, height: bottom - top } : { top: 0, height: 0 };
}

/** How far the site's floating header reaches into the banner, so the words start below it. */
function headerOverlap(top: number): number {
  const header = anchorOf('HEADER')?.getBoundingClientRect();
  return header ? Math.max(0, header.bottom - top - globalThis.scrollY) : 0;
}

/**
 * Takes the place of the site's opening banner at the same height, and puts
 * the original back untouched when it goes.
 */
function swap(stage: Stage, root: HTMLElement): HTMLElement {
  const slot = slotOf('HERO');
  const original = slot ? originalOf(slot) : null;
  if (!slot || !original) throw new Error('HERO');
  const { top, height } = boxOf(original);
  root.style.setProperty('--wx-hero-height', `${height}px`);
  root.style.setProperty('--wx-hero-top', `${headerOverlap(top)}px`);
  slot.append(stage.bag.node(el('div', { class: 'wx-hero-frame' }, root)));
  original.hidden = true;
  stage.bag.add(() => {
    original.hidden = false;
  });
  return root;
}

/** White is readable on the bright brand red only when every word is heading size. */
const onlyHeading = (stage: Stage): boolean =>
  ['eyebrow', 'body', 'countdown_to'].every((key) => text(stage.values, key) === '');

function hero(stage: Stage, media: HTMLElement | null, position: string, ...words: (HTMLElement | null)[]): HTMLElement {
  const root = el(
    'section',
    { class: 'wx wx-hero', 'aria-labelledby': headingId(stage), 'data-wx-align': choice(stage.values, 'align', ALIGNS), 'data-wx-media': media ? position : 'NONE' },
    media,
    el('div', { class: 'wx-words' }, ...words)
  );
  wear(root, stage.values, onlyHeading(stage));
  return swap(stage, root);
}

/** A campaign's opening banner. */
export const heroBanner: Draw = (stage) =>
  hero(
    stage,
    picture(stage, { className: 'wx-media', eager: true }),
    choice(stage.values, 'image_position', IMAGE_POSITIONS),
    badge(stage),
    eyebrow(stage),
    heading(stage, 'h1'),
    body(stage),
    countdown(stage),
    buttons(stage)
  );

/** A video as the opening banner. */
export const videoHero: Draw = (stage) => {
  const { frame, transcript } = video(stage);
  return hero(stage, el('div', { class: 'wx-media' }, frame), 'RIGHT', eyebrow(stage), heading(stage, 'h1'), body(stage), buttons(stage), transcript);
};

/** The opening banner on screen: a campaign's when one took its place, else the site's own. */
export function currentHero(): HTMLElement | null {
  const slot = slotOf('HERO');
  return slot?.querySelector<HTMLElement>('.wx-hero') ?? slot?.querySelector<HTMLElement>('[data-wx-anchor="HERO"]') ?? null;
}
