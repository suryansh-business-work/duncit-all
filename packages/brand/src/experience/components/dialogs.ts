import { el } from '../el';
import { countdown } from '../parts/countdown';
import { openDialog } from '../parts/dialog';
import { leadForm } from '../parts/form';
import { picture } from '../parts/picture';
import { body, buttons, closeButton, eyebrow, heading } from '../parts/words';
import type { Draw, Stage } from '../stage';
import { wear } from '../surface';
import { choice } from '../values';

const CENTERED = ['CENTER', 'LEFT', 'RIGHT'] as const;
const SIZES = ['MEDIUM', 'SMALL', 'LARGE'] as const;

type Part = HTMLElement | null;

function dialog(stage: Stage, className: string, ...words: Part[]): HTMLElement {
  // Always a cross: whatever the campaign says, a visitor can close what covers the page.
  const root = openDialog(stage, className, closeButton(stage), picture(stage, { className: 'wx-media' }), el('div', { class: 'wx-words' }, ...words));
  root.dataset.wxAlign = choice(stage.values, 'align', CENTERED);
  root.dataset.wxSize = choice(stage.values, 'size', SIZES);
  wear(root, stage.values);
  return root;
}

const promotion = (stage: Stage): Part[] => [eyebrow(stage), heading(stage, 'h2'), body(stage), countdown(stage), buttons(stage)];

/** A promotion over the page, on a trigger or as the visitor leaves. Also the occasion's greeting. */
export const popup: Draw = (stage) => dialog(stage, 'wx-popup', ...promotion(stage));

/** Covers the whole screen until it is closed. */
export const takeover: Draw = (stage) => dialog(stage, 'wx-takeover', ...promotion(stage));

/** The lead form over the page. */
export const formPopup: Draw = (stage) => dialog(stage, 'wx-popup wx-form-popup', eyebrow(stage), heading(stage, 'h2'), body(stage), leadForm(stage));
