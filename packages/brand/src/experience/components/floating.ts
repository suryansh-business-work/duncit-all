import { el } from '../el';
import { countdown } from '../parts/countdown';
import { picture } from '../parts/picture';
import { badge, body, button, closeIfAllowed, eyebrow, heading, headingId } from '../parts/words';
import type { Draw, Stage } from '../stage';
import { wear } from '../surface';
import { choice } from '../values';

const CORNERS = ['BOTTOM_RIGHT', 'BOTTOM_LEFT'] as const;

type Part = HTMLElement | null;

function float(stage: Stage, className: string, label: Readonly<Record<string, string>>, ...parts: Part[]): HTMLElement {
  const root = el('aside', { class: `wx wx-float ${className}`, 'data-wx-corner': choice(stage.values, 'position', CORNERS), ...label }, ...parts, closeIfAllowed(stage));
  wear(root, stage.values);
  document.body.append(stage.bag.node(root));
  return root;
}

/** A button that stays in a corner. Also the occasion's. */
export const floatingButton: Draw = (stage) => {
  const action = button(stage, 'cta', 'wx-btn');
  if (!action) throw new Error('cta_url');
  return float(stage, 'wx-float-button', { 'aria-label': stage.settings.copy.quickLink }, action);
};

/** A small card that slides into a corner. Also the occasion's. */
export const slideInCard: Draw = (stage) =>
  float(
    stage,
    'wx-card',
    { 'aria-labelledby': headingId(stage) },
    picture(stage, { className: 'wx-media' }),
    el('div', { class: 'wx-words' }, eyebrow(stage), heading(stage, 'h2'), body(stage), button(stage, 'cta', 'wx-btn'))
  );

/** A bar that stays at the bottom of the screen. */
export const stickyBottomBar: Draw = (stage) => {
  const root = el(
    'section',
    { class: 'wx wx-sticky', 'aria-labelledby': headingId(stage) },
    el('div', { class: 'wx-sticky-words' }, badge(stage), heading(stage, 'p'), countdown(stage)),
    button(stage, 'cta', 'wx-btn'),
    closeIfAllowed(stage)
  );
  wear(root, stage.values);
  document.body.append(stage.bag.node(root));
  return root;
};
