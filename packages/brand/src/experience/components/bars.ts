import { drawMarks } from '../drawing-loader';
import { el } from '../el';
import { place } from '../flow';
import { badge, button, closeIfAllowed, heading, headingId } from '../parts/words';
import { countdown } from '../parts/countdown';
import type { Draw, Stage } from '../stage';
import { wear } from '../surface';
import { choice, flag } from '../values';

const ALIGNS = ['CENTER', 'LEFT', 'RIGHT'] as const;

type Part = HTMLElement | null;

/** A thin line across the page, in whichever place it was given. */
function bar(stage: Stage, className: string, before: Part[], after: Part[]): HTMLElement {
  const root = el(
    'section',
    {
      class: `wx wx-bar ${className}`,
      'aria-labelledby': headingId(stage),
      'data-wx-align': choice(stage.values, 'align', ALIGNS),
      'data-wx-sticky': flag(stage.values, 'sticky'),
    },
    el('div', { class: 'wx-bar-inner' }, ...before, heading(stage, 'p'), ...after),
    closeIfAllowed(stage)
  );
  wear(root, stage.values);
  return place(stage, root);
}

/** An announcement or an offer above the header. Also the occasion's own bar. */
export const announcementBar: Draw = (stage) => bar(stage, 'wx-announcement', [badge(stage)], [button(stage, 'cta', 'wx-bar-link')]);

/** A countdown as a thin bar, for the top of the page. */
export const countdownBar: Draw = (stage) => bar(stage, 'wx-countdown-bar', [], [countdown(stage), button(stage, 'cta', 'wx-bar-link')]);

/** A greeting between two small marks. */
export const greetingStrip: Draw = (stage) => {
  const marks = [el('span', { class: 'wx-strip-marks', 'aria-hidden': 'true' }), el('span', { class: 'wx-strip-marks', 'aria-hidden': 'true' })];
  const root = bar(stage, 'wx-strip', [marks[0]], [marks[1]]);
  drawMarks(stage, marks);
  return root;
};
