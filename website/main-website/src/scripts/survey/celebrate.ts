/**
 * The thank-you's little party: the tick draws itself and a handful of
 * confetti bits burst out and fall. Nothing moves for a visitor who asked for
 * less motion; the tick is simply there.
 */
import { animate, stagger } from 'animejs';
import { el, reducedMotion } from './dom';

const TONES = ['sv-bit--primary', 'sv-bit--secondary', 'sv-bit--tertiary'];
const BITS = 36;

/** A spread of numbers in [-range, range], deterministic per index so no two bits fly the same way. */
const spread = (index: number, range: number, salt: number): number => (((index * 9301 + salt * 49297) % 233280) / 233280) * 2 * range - range;

export function celebrate(check: SVGElement, path: SVGPathElement, confetti: HTMLElement): void {
  if (reducedMotion()) return;
  animate(check, { scale: [0.4, 1], opacity: [0, 1], duration: 650, ease: 'outElastic(1, .55)' });
  const length = path.getTotalLength();
  path.style.strokeDasharray = String(length);
  animate(path, { strokeDashoffset: [length, 0], duration: 600, delay: 250, ease: 'outQuart' });
  const bits = Array.from({ length: BITS }, (_, index) => el('span', { class: `sv-bit ${TONES[index % TONES.length]}` }));
  confetti.replaceChildren(...bits);
  animate(bits, {
    translateX: (_target?: unknown, index = 0) => spread(index, 220, 1),
    translateY: (_target?: unknown, index = 0) => spread(index, 160, 2) + 120,
    rotate: (_target?: unknown, index = 0) => spread(index, 540, 3),
    opacity: { from: 1, to: 0, ease: 'inQuad' },
    duration: 1600,
    delay: stagger(12, { start: 200 }),
    ease: 'outCubic',
    onComplete: () => confetti.replaceChildren(),
  });
}
