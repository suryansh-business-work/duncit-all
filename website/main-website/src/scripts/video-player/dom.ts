/** The player's shared looks (one control-bar button style and a helper that makes such a button) and what it needs from the page that uses it. */
import type { CaptionCue, CaptionLanguage, TutorialSpoken } from '@duncit/utils';
import { el, icon } from '../survey/dom';

export const PLAYER_BUTTON =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function controlButton(label: string, glyph: string): HTMLButtonElement {
  return el('button', { class: PLAYER_BUTTON, attrs: { type: 'button', 'aria-label': label, title: label } }, [icon(glyph)]);
}

/** Changes what a control button says and shows (play ↔ pause, mute ↔ unmute). */
export function relabel(button: HTMLButtonElement, label: string, glyph: string): void {
  button.setAttribute('aria-label', label);
  button.title = label;
  button.replaceChildren(icon(glyph));
}

/** Every word the player shows or says, already in the visitor's language. `{title}` / `{seconds}` / `{language}` are filled in here. */
export interface PlayerCopy {
  label: string;
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  volume: string;
  seek: string;
  back: string;
  forward: string;
  speed: string;
  normalSpeed: string;
  /** The spoken-language button: "Language: {language}". */
  audio: string;
  captions: string;
  captionsOff: string;
  captionsEn: string;
  captionsHi: string;
  fullscreen: string;
  exitFullscreen: string;
  pip: string;
  share: string;
  download: string;
  error: string;
}

/** One language's subtitles for a video. */
export interface CaptionTrack {
  language: CaptionLanguage;
  cues: CaptionCue[];
}

export interface PlayerSource {
  /** Whose subtitles to ask for (a Learning's id, or the app id for a promo video). */
  id: string;
  src: string;
  poster: string;
  title: string;
  /** The languages it can be heard in; left out for a video with one recording. */
  spoken?: TutorialSpoken;
}

export interface PlayerHooks {
  /** The video's subtitle tracks; asked once each time a video is loaded. */
  loadCaptions: (id: string) => Promise<CaptionTrack[]>;
  /** Called as the video plays, with the position and length in seconds. */
  onProgress?: (position: number, duration: number) => void;
}
