/**
 * What goes behind white words and icons over a photo or a video, on mWeb and
 * in the app. Nobody knows the picture beforehand, so each strength is the
 * lightest that still keeps WCAG 2.2 AA on plain white, the worst one; it sits
 * behind the words alone, so the rest of the picture stays as it is.
 */
export const MEDIA_SCRIM = {
  /** Where a scrim fades out into the picture. */
  clear: 'rgba(0,0,0,0)',
  /** Behind full white words: 4.5:1. Softer white does not reach it. */
  text: 'rgba(0,0,0,0.55)',
  /** Behind an icon on its own: 3:1. */
  control: 'rgba(0,0,0,0.45)',
  /** A chip on the scrim: one step darker than it. */
  chip: 'rgba(0,0,0,0.35)',
} as const;

/** How far past the words a scrim fades out, in px. The words never sit on the fade. */
export const MEDIA_SCRIM_FADE = 24;
