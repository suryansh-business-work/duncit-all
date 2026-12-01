import type { KeyMap } from '../shared/labels';

/** What each choice in the editor is called. The values are the server's own. */

export const PRESET_KEY: KeyMap = {
  '720P': 'simulatorEditor.preset.p720',
  '1080P': 'simulatorEditor.preset.p1080',
  '1440P': 'simulatorEditor.preset.p1440',
  '2160P': 'simulatorEditor.preset.p2160',
};

const SHAPE_KEY = {
  '9:16': 'simulatorEditor.aspect.portrait',
  '16:9': 'simulatorEditor.aspect.landscape',
  '1:1': 'simulatorEditor.aspect.square',
  '4:5': 'simulatorEditor.aspect.tall',
} as const;

/** A new video may keep the shape of the recorded screen. */
export const NEW_ASPECT_KEY: KeyMap = { ...SHAPE_KEY, DEVICE: 'simulatorEditor.aspect.device' };

/** A video on the timeline may have a size nothing names. */
export const OUTPUT_ASPECT_KEY: KeyMap = { ...SHAPE_KEY, CUSTOM: 'simulatorEditor.aspect.custom' };
export const OUTPUT_PRESET_KEY: KeyMap = { ...PRESET_KEY, CUSTOM: 'simulatorEditor.aspect.custom' };

export const PRIVACY_KEY: KeyMap = {
  PENDING: 'simulatorEditor.privacy.pending',
  APPROVED: 'simulatorEditor.privacy.approved',
  REJECTED: 'simulatorEditor.privacy.rejected',
};

export const FIT_KEY: KeyMap = { CONTAIN: 'simulatorEditor.fit.contain', COVER: 'simulatorEditor.fit.cover' };

export const FRAME_KEY: KeyMap = {
  NONE: 'simulatorEditor.frame.none',
  PHONE: 'simulatorEditor.frame.phone',
  TABLET: 'simulatorEditor.frame.tablet',
  BROWSER: 'simulatorEditor.frame.browser',
};

export const TRANSITION_KEY: KeyMap = {
  NONE: 'simulatorEditor.transition.none',
  FADE: 'simulatorEditor.transition.fade',
  SLIDE: 'simulatorEditor.transition.slide',
};

export const POSITION_KEY: KeyMap = {
  TOP: 'simulatorEditor.position.top',
  CENTER: 'simulatorEditor.position.center',
  BOTTOM: 'simulatorEditor.position.bottom',
};

export const STYLE_KEY: KeyMap = {
  TITLE: 'simulatorEditor.style.title',
  SUBTITLE: 'simulatorEditor.style.subtitle',
  CALLOUT: 'simulatorEditor.style.callout',
};

export const ANIMATION_KEY: KeyMap = {
  NONE: 'simulatorEditor.animation.none',
  FADE: 'simulatorEditor.animation.fade',
  SLIDE_UP: 'simulatorEditor.animation.slideUp',
  POP: 'simulatorEditor.animation.pop',
};

export const CAPTION_STYLE_KEY: KeyMap = {
  BOX: 'simulatorEditor.captionStyle.box',
  PLAIN: 'simulatorEditor.captionStyle.plain',
  HIGHLIGHT: 'simulatorEditor.captionStyle.highlight',
};

export const FPS_KEY: KeyMap = {
  '24': 'simulatorEditor.fps.f24',
  '30': 'simulatorEditor.fps.f30',
  '60': 'simulatorEditor.fps.f60',
};

export const QUALITY_KEY: KeyMap = {
  STANDARD: 'simulatorEditor.quality.standard',
  HIGH: 'simulatorEditor.quality.high',
};

/** Why a version was saved, when it was not a person's own edit. */
export const VERSION_NOTE_KEY: KeyMap = {
  AUTO_EDIT: 'simulatorEditor.versions.noteAutoEdit',
  RESTORED: 'simulatorEditor.versions.noteRestored',
  NARRATION: 'simulatorEditor.versions.noteNarration',
  TRANSLATED: 'simulatorEditor.versions.noteTranslated',
};

export type AssetKind = 'VOICE' | 'MUSIC' | 'IMAGE';

export const ASSET_TITLE_KEY: Readonly<Record<AssetKind, string>> = {
  VOICE: 'simulatorEditor.asset.voiceTitle',
  MUSIC: 'simulatorEditor.asset.musicTitle',
  IMAGE: 'simulatorEditor.asset.imageTitle',
};
