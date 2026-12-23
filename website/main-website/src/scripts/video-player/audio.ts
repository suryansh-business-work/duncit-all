/**
 * The spoken language: one button that names the language being heard and
 * moves to the next one the video has (English ↔ Hindi), like the Learnings
 * players in mWeb and the app. The other recording takes over at the same
 * second. Hidden for a video with one language; the choice is remembered.
 */
import { interpolate } from '@duncit/i18n';
import { nextTutorialAudio, toTutorialAudioChoice, tutorialAudio, type CaptionLanguage, type TutorialAudio, type TutorialSpoken } from '@duncit/utils';
import { el, icon } from '../survey/dom';
import type { PlayerCopy } from './dom';

export const AUDIO_PREF_KEY = 'duncit_audio_lang';

function readPreference(): CaptionLanguage | null {
  try {
    return toTutorialAudioChoice(globalThis.localStorage.getItem(AUDIO_PREF_KEY));
  } catch (error) {
    console.warn('audio preference unavailable', error);
    return null;
  }
}

function savePreference(language: CaptionLanguage): void {
  try {
    globalThis.localStorage.setItem(AUDIO_PREF_KEY, language);
  } catch (error) {
    console.warn('audio preference not kept', error);
  }
}

export interface AudioLanguage {
  button: HTMLButtonElement;
  /** The recording to play for a newly opened video; none given means it has one language. */
  open: (src: string, spoken: TutorialSpoken | undefined) => string;
}

export function createAudioLanguage(copy: PlayerCopy, onSwitch: (src: string) => void): AudioLanguage {
  const names: Record<CaptionLanguage, string> = { en: copy.captionsEn, hi: copy.captionsHi };
  const name = el('span');
  const button = el(
    'button',
    {
      class:
        'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 font-head text-xs font-bold whitespace-nowrap text-white transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
      attrs: { type: 'button', hidden: true },
    },
    [icon('fa-language'), name],
  );
  let onNext: () => void = () => undefined;
  button.addEventListener('click', () => onNext());

  /** Names the language being heard and gets the button ready for the next one. */
  const show = (spoken: TutorialSpoken, audio: TutorialAudio): string => {
    const label = interpolate(copy.audio, { language: names[audio.language] });
    name.textContent = names[audio.language];
    button.setAttribute('aria-label', label);
    button.title = label;
    button.hidden = audio.available.length < 2;
    onNext = () => {
      const next = nextTutorialAudio(audio);
      savePreference(next);
      onSwitch(show(spoken, tutorialAudio(spoken, [next])));
    };
    return audio.video_url;
  };

  return {
    button,
    open: (src, spoken) => {
      button.hidden = true;
      return spoken ? show(spoken, tutorialAudio(spoken, [readPreference(), document.documentElement.lang])) : src;
    },
  };
}
