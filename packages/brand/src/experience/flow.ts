import { Bag } from './bag';
import type { Stage } from './stage';
import { slotOf } from './stage';
import { prefersReducedMotion } from './visitor';

/** How long the page takes to make room for something that arrived late. */
const SLIDE_MS = 300;

/** Set by SiteExperience.astro as the first frame begins, a little before the browser reports its first paint. */
interface FirstFrame {
  duncitFirstFrame?: boolean;
}

/** Whether the visitor has seen anything of this page yet, or is about to. */
const hasPainted = (): boolean => (globalThis as FirstFrame).duncitFirstFrame === true || globalThis.performance.getEntriesByType('paint').length > 0;

/** A site's floating header, which keeps below a campaign's bar (`data-wx-follow`). */
const followsTop = (element: HTMLElement): boolean => 'wxFollow' in element.dataset;

/** A fixed element does not move with the flow, unless it follows the top bar. */
const moves = (element: Element): element is HTMLElement =>
  element instanceof HTMLElement && (globalThis.getComputedStyle(element).position !== 'fixed' || followsTop(element));

/** A slot has no box of its own: what stands in it moves instead. */
const boxesOf = (element: Element): Element[] => (element.matches('[data-wx-slot]') ? [...element.children] : [element]);

/** Everything that comes after an element on the page, and so moves when it grows. */
function followersOf(element: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  let node: Element | null = element;
  while (node && node !== document.body) {
    for (let next = node.nextElementSibling; next; next = next.nextElementSibling) found.push(...boxesOf(next).filter(moves));
    node = node.parentElement;
  }
  return found;
}

/** The first follower that stands in the flow, whose place tells how far the page moved. A floating header is moved later. */
const markerOf = (followers: readonly HTMLElement[]): HTMLElement | null =>
  followers.find((element) => !followsTop(element) && element.getBoundingClientRect().height > 0) ?? null;

const isOnScreen = (element: HTMLElement): boolean => {
  const box = element.getBoundingClientRect();
  return box.bottom > 0 && box.top < globalThis.innerHeight;
};

/** An element on its way to its new place. Two components that arrive together move it once, by both. */
interface Slide {
  /** Its own inline style, put back exactly. */
  style: string | null;
  offset: number;
  slides: number;
}

const sliding = new Map<HTMLElement, Slide>();

/** Keeps an element where the visitor last saw it. */
function hold(element: HTMLElement, distance: number): Slide {
  const slide = sliding.get(element) ?? { style: element.getAttribute('style'), offset: 0, slides: 0 };
  slide.offset += distance;
  slide.slides += 1;
  sliding.set(element, slide);
  element.style.transition = 'none';
  element.style.transform = `translateY(${-slide.offset}px)`;
  return slide;
}

function letGo(element: HTMLElement, slide: Slide): void {
  slide.offset = 0;
  element.style.transition = ['transform', `${SLIDE_MS}ms`, 'ease'].join(' ');
  element.style.transform = 'translateY(0)';
}

/** Puts an element's own style back once nothing moves it any more. */
function release(element: HTMLElement, slide: Slide): void {
  slide.slides -= 1;
  if (slide.slides > 0) return;
  sliding.delete(element);
  if (slide.style === null) element.removeAttribute('style');
  else element.setAttribute('style', slide.style);
}

/**
 * Holds everything below where it was and lets it slide to its new place, so
 * nothing the visitor is reading jumps.
 */
function slide(followers: readonly HTMLElement[], distance: number, bag: Bag): void {
  const moving = new Bag();
  bag.add(() => moving.dispose());
  const held = followers.map((element) => ({ element, slide: hold(element, distance) }));
  for (const { element, slide: one } of held) moving.add(() => release(element, one));
  moving.frame(() => {
    for (const { element, slide: one } of held) letGo(element, one);
    moving.after(SLIDE_MS, () => moving.dispose());
  });
}

/**
 * Puts a component into its slot. Straight away when nothing has been painted
 * or the slot is off screen; otherwise the page makes room smoothly.
 */
export function place(stage: Stage, root: HTMLElement): HTMLElement {
  const slot = slotOf(stage.item.placement);
  if (!slot) throw new Error(stage.item.placement);
  // A page of its own takes the place of its skeleton; there is nothing to move.
  const slides = stage.item.placement !== 'PAGE' && hasPainted() && !prefersReducedMotion();
  // Only what can be seen is held: what is below the screen moves unseen, and a browser counts holding it as a jump.
  const followers = slides ? followersOf(slot).filter(isOnScreen) : [];
  const marker = markerOf(followers);
  const before = marker?.getBoundingClientRect().top ?? 0;
  slot.append(stage.bag.node(root));
  const distance = (marker?.getBoundingClientRect().top ?? 0) - before;
  if (distance > 0 && isOnScreen(root)) slide(followers, distance, stage.bag);
  return root;
}
