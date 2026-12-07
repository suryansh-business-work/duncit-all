/**
 * Small DOM and motion helpers for the survey page. Every animation goes
 * through `motion`, which does nothing for a visitor who asked for less
 * motion: they get the end state at once.
 */
import { animate, stagger } from 'animejs';

type Attrs = Record<string, string | number | boolean | null | undefined>;

/** An element with a class, attributes and children; `text` is set as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { class?: string; text?: string; attrs?: Attrs } = {},
  children: (Node | null | false)[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.class) node.className = options.class;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

/** A catch handler that logs where a background step failed; nothing on the page waits for it. */
export const report =
  (where: string) =>
  (error: unknown): void =>
    console.error(where, error);

/** A Font Awesome glyph, hidden from screen readers (the text beside it says the same). */
export const icon = (name: string): HTMLElement => el('i', { class: `fa-solid ${name}`, attrs: { 'aria-hidden': 'true' } });

export const reducedMotion = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** A screen arriving: rises and fades in, its parts one after another. */
export function enter(root: HTMLElement, direction: 1 | -1 = 1): void {
  if (reducedMotion()) return;
  const parts = root.querySelectorAll<HTMLElement>('[data-enter]');
  animate(root, { opacity: [0, 1], translateY: [24 * direction, 0], duration: 450, ease: 'outQuint' });
  if (parts.length > 0) animate(parts, { opacity: [0, 1], translateY: [14, 0], duration: 420, delay: stagger(55, { start: 120 }), ease: 'outQuint' });
}

/** A screen leaving; resolves when it is gone, at once without motion. */
export function leave(root: HTMLElement, direction: 1 | -1 = 1): Promise<void> {
  if (reducedMotion() || root.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    animate(root, { opacity: [1, 0], translateY: [0, -18 * direction], duration: 220, ease: 'inQuad', onComplete: () => resolve() });
  });
}

/** A gentle shake: the answer on this screen needs a fix. */
export function nudge(target: HTMLElement): void {
  if (reducedMotion()) return;
  animate(target, { translateX: [0, -8, 8, -5, 5, 0], duration: 380, ease: 'inOutSine' });
}

/** A small pop when something is picked. */
export function pop(target: HTMLElement): void {
  if (reducedMotion()) return;
  animate(target, { scale: [1, 1.04, 1], duration: 260, ease: 'outQuad' });
}

/** The welcome's logo settling in. */
export function introLogo(target: HTMLElement): void {
  if (reducedMotion()) return;
  animate(target, { opacity: [0, 1], scale: [0.85, 1], rotate: [-6, 0], duration: 700, ease: 'outElastic(1, .6)' });
}
