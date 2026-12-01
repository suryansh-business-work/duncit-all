import { el } from '../el';
import { place } from '../flow';
import { countdown } from '../parts/countdown';
import { leadForm } from '../parts/form';
import { picture } from '../parts/picture';
import { video } from '../parts/video';
import { badge, body, buttons, button, closeIfAllowed, eyebrow, heading, headingId } from '../parts/words';
import type { Draw, Stage } from '../stage';
import { wear } from '../surface';
import { choice, text } from '../values';

const ALIGNS = ['LEFT', 'CENTER', 'RIGHT'] as const;
const CENTERED = ['CENTER', 'LEFT', 'RIGHT'] as const;
const IMAGE_POSITIONS = ['RIGHT', 'LEFT', 'TOP', 'BACKGROUND'] as const;

type Part = HTMLElement | null;

interface BannerOptions {
  className: string;
  aligns?: typeof ALIGNS | typeof CENTERED;
  media?: Part;
  mediaPosition?: string;
}

/** A card between two sections of the page: words on one side, a picture or a video on the other. */
function banner(stage: Stage, { className, aligns = ALIGNS, media = null, mediaPosition = 'RIGHT' }: BannerOptions, ...words: Part[]): HTMLElement {
  const root = el(
    'section',
    {
      class: `wx wx-banner ${className}`,
      'aria-labelledby': headingId(stage),
      'data-wx-align': choice<string>(stage.values, 'align', aligns),
      'data-wx-media': media ? mediaPosition : 'NONE',
    },
    media,
    el('div', { class: 'wx-words' }, ...words),
    closeIfAllowed(stage)
  );
  wear(root, stage.values);
  return place(stage, root);
}

/** A promotion between two sections. Also the occasion's own banner. */
export const inlineBanner: Draw = (stage) =>
  banner(
    stage,
    { className: 'wx-inline', media: picture(stage, { className: 'wx-media' }), mediaPosition: choice(stage.values, 'image_position', IMAGE_POSITIONS) },
    badge(stage),
    eyebrow(stage),
    heading(stage, 'h2'),
    body(stage),
    buttons(stage)
  );

/** A countdown between two sections. */
export const countdownBanner: Draw = (stage) =>
  banner(stage, { className: 'wx-countdown', aligns: CENTERED }, heading(stage, 'h2'), body(stage), countdown(stage), buttons(stage));

/** A video with words beside it. */
export const videoBanner: Draw = (stage) => {
  const { frame, transcript } = video(stage);
  const media = el('div', { class: 'wx-media' }, frame, transcript);
  return banner(stage, { className: 'wx-video-banner', media }, eyebrow(stage), heading(stage, 'h2'), body(stage), buttons(stage));
};

/** The lead form as a section of the page. */
export const formBanner: Draw = (stage) =>
  banner(
    stage,
    { className: 'wx-form-banner', media: picture(stage, { className: 'wx-media' }), mediaPosition: 'LEFT' },
    eyebrow(stage),
    heading(stage, 'h2'),
    body(stage),
    leadForm(stage)
  );

/** One button for the occasion, in the flow of the page. */
export const inlineButton: Draw = (stage) => {
  const root = el('div', { class: 'wx wx-inline-cta' }, button(stage, 'cta', 'wx-btn'), closeIfAllowed(stage));
  wear(root, stage.values);
  return place(stage, root);
};

/** A greeting written into the page. */
export const greetingText: Draw = (stage) => {
  const root = el(
    'section',
    { class: 'wx wx-greeting', 'aria-labelledby': headingId(stage), 'data-wx-align': choice(stage.values, 'align', CENTERED), 'data-wx-theme': 'SITE' },
    heading(stage, 'p'),
    body(stage)
  );
  return place(stage, root);
};

/** An illustration between two sections. One that is described is a figure; one that is not only decorates. */
export const illustration: Draw = (stage) => {
  const media = picture(stage, { className: 'wx-illustration-picture', decorative: text(stage.values, 'image_alt') === '' });
  if (!media) throw new Error('image_desktop');
  return place(stage, el('figure', { class: 'wx wx-illustration' }, media));
};
