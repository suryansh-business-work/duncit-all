import type {
  ReelCorner,
  ReelFit,
  ReelMotion,
  ReelTextAnimation,
  ReelTextPosition,
  ReelTextStyle,
  ReelTransition,
} from '@duncit/gql-types';
import type { ReelAspect, ReelAssetSource, ReelCaptionStyle, ReelLogoAnimation, ReelLowerThird } from '../types';

/**
 * The copy key each option of the inspector's selects reads as. Written out
 * literally — the localization gate finds a key only by its literal text, so a
 * key composed from the value would ship unrendered. Typed by the generated
 * enums, so a value the server adds is a compile error here until it has a label.
 */

export const FIT_LABEL: Readonly<Record<ReelFit, string>> = {
  COVER: 'ai.reels.editor.fitCover',
  CONTAIN: 'ai.reels.editor.fitContain',
};

export const MOTION_LABEL: Readonly<Record<ReelMotion, string>> = {
  NONE: 'ai.reels.editor.motionNone',
  ZOOM_IN: 'ai.reels.editor.motionZoomIn',
  ZOOM_OUT: 'ai.reels.editor.motionZoomOut',
  PAN_LEFT: 'ai.reels.editor.motionPanLeft',
  PAN_RIGHT: 'ai.reels.editor.motionPanRight',
};

export const TRANSITION_LABEL: Readonly<Record<ReelTransition, string>> = {
  NONE: 'ai.reels.editor.transitionNone',
  FADE: 'ai.reels.editor.transitionFade',
  SLIDE: 'ai.reels.editor.transitionSlide',
  WIPE: 'ai.reels.editor.transitionWipe',
};

export const POSITION_LABEL: Readonly<Record<ReelTextPosition, string>> = {
  TOP: 'ai.reels.editor.positionTop',
  CENTER: 'ai.reels.editor.positionCenter',
  BOTTOM: 'ai.reels.editor.positionBottom',
};

export const STYLE_LABEL: Readonly<Record<ReelTextStyle, string>> = {
  TITLE: 'ai.reels.editor.styleTitle',
  SUBTITLE: 'ai.reels.editor.styleSubtitle',
  CAPTION: 'ai.reels.editor.styleCaption',
};

export const ANIMATION_LABEL: Readonly<Record<ReelTextAnimation, string>> = {
  NONE: 'ai.reels.editor.animationNone',
  FADE: 'ai.reels.editor.animationFade',
  POP: 'ai.reels.editor.animationPop',
  SLIDE_UP: 'ai.reels.editor.animationSlideUp',
  TYPEWRITER: 'ai.reels.editor.animationTypewriter',
};

export const CORNER_LABEL: Readonly<Record<ReelCorner, string>> = {
  TOP_LEFT: 'ai.reels.editor.cornerTopLeft',
  TOP_RIGHT: 'ai.reels.editor.cornerTopRight',
  BOTTOM_LEFT: 'ai.reels.editor.cornerBottomLeft',
  BOTTOM_RIGHT: 'ai.reels.editor.cornerBottomRight',
  CENTER: 'ai.reels.editor.cornerCenter',
};

export const ASPECT_LABEL: Readonly<Record<ReelAspect, string>> = {
  PORTRAIT: 'ai.reels.settings.aspectPortrait',
  SQUARE: 'ai.reels.settings.aspectSquare',
  LANDSCAPE: 'ai.reels.settings.aspectLandscape',
};

export const CAPTION_STYLE_LABEL: Readonly<Record<ReelCaptionStyle, string>> = {
  PLAIN: 'ai.reels.settings.captionsPlain',
  BOX: 'ai.reels.settings.captionsBox',
  HIGHLIGHT: 'ai.reels.settings.captionsHighlight',
};

export const LOGO_ANIMATION_LABEL: Readonly<Record<ReelLogoAnimation, string>> = {
  NONE: 'marketing.videoGen.ending.animationNone',
  FADE: 'marketing.videoGen.ending.animationFade',
  POP: 'marketing.videoGen.ending.animationPop',
  SLIDE: 'marketing.videoGen.ending.animationSlide',
};

export const SIDE_LABEL: Readonly<Record<ReelLowerThird['side'], string>> = {
  LEFT: 'marketing.videoGen.ending.left',
  RIGHT: 'marketing.videoGen.ending.right',
};

/** Where a file came from, as the footage list says it. */
export const SOURCE_LABEL: Readonly<Record<ReelAssetSource, string>> = {
  DRIVE: 'ai.reels.sources.fromDrive',
  UPLOAD: 'ai.reels.sources.fromUpload',
  STOCK: 'ai.reels.sources.fromStock',
  GENERATED: 'ai.reels.sources.fromGenerated',
};

/** A select's options, in the order the labels are written. */
export function optionsOf<T extends string>(
  labels: Readonly<Record<T, string>>,
  t: (key: string) => string
): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: t(labels[value]) }));
}

/** The values a label map covers, as the non-empty tuple z.enum wants. */
export const valuesOf = <T extends string>(labels: Readonly<Record<T, string>>): [T, ...T[]] =>
  Object.keys(labels) as [T, ...T[]];
