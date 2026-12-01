import { moment } from '../clock';
import type { ExperienceWord } from '../copy';
import { el } from '../el';
import type { Stage } from '../stage';
import { text } from '../values';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNITS = [
  { word: 'days', of: (left: number) => Math.floor(left / DAY) },
  { word: 'hours', of: (left: number) => Math.floor((left % DAY) / HOUR) },
  { word: 'minutes', of: (left: number) => Math.floor((left % HOUR) / MINUTE) },
  { word: 'seconds', of: (left: number) => Math.floor((left % MINUTE) / SECOND) },
] as const satisfies readonly { word: ExperienceWord; of: (left: number) => number }[];

/**
 * The numbers until a moment. A timer is never read out by itself each second;
 * somebody who moves to it hears where it stands. At zero the component goes,
 * or its closing words take the place of the numbers.
 */
export function countdown(stage: Stage): HTMLElement | null {
  const target = moment(text(stage.values, 'countdown_to'));
  if (target === null) return null;
  const { copy } = stage.settings;
  const numbers = UNITS.map(() => el('b', { class: 'wx-number' }));
  const cells = UNITS.map(({ word }, at) => el('span', { class: 'wx-unit' }, numbers[at], ' ', el('span', { class: 'wx-unit-name' }, copy[word])));
  const root = el('div', { class: 'wx-timer', role: 'timer', 'aria-label': copy.timeLeft }, ...cells);
  let timer = 0;

  const finish = () => {
    globalThis.clearTimeout(timer);
    stage.endings.delete(finish);
    if (text(stage.values, 'countdown_end') !== 'SHOW_TEXT') {
      stage.end();
      return;
    }
    root.removeAttribute('role');
    root.removeAttribute('aria-label');
    root.replaceChildren(el('strong', { class: 'wx-timer-end' }, text(stage.values, 'countdown_end_text')));
  };

  const tick = () => {
    const left = target - stage.now();
    if (left <= 0) {
      finish();
      return;
    }
    for (const [at, { of }] of UNITS.entries()) numbers[at].textContent = String(of(left)).padStart(2, '0');
    // Just past the next whole second, when the numbers change.
    timer = Number(globalThis.setTimeout(tick, (left % SECOND) + 1));
  };

  stage.endings.add(finish);
  stage.bag.add(() => globalThis.clearTimeout(timer));
  tick();
  return root;
}
