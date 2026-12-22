/**
 * Subtitles: the line on screen (a polite live region, so it is read out as
 * it changes), and the menu that picks English, Hindi or none. The visitor's
 * choice is remembered for the next video; the first time, the track in the
 * page's language is shown when there is one (`pickCaptionLanguage`).
 */
import { activeCue, pickCaptionLanguage, type CaptionChoice, type CaptionLanguage } from '@duncit/utils';
import { el } from '../survey/dom';
import { createMenu, type PlayerMenu } from './menu';
import type { CaptionTrack, PlayerCopy } from './dom';

export const CAPTION_PREF_KEY = 'duncit_caption_lang';

function readPreference(): CaptionChoice | null {
  try {
    const value = globalThis.localStorage.getItem(CAPTION_PREF_KEY);
    return value === 'en' || value === 'hi' || value === 'off' ? value : null;
  } catch (error) {
    console.warn('caption preference unavailable', error);
    return null;
  }
}

function savePreference(choice: CaptionChoice): void {
  try {
    globalThis.localStorage.setItem(CAPTION_PREF_KEY, choice);
  } catch (error) {
    console.warn('caption preference not kept', error);
  }
}

export interface Captions {
  overlay: HTMLElement;
  menu: PlayerMenu<CaptionChoice>;
  setTracks: (tracks: readonly CaptionTrack[]) => void;
  render: (ms: number) => void;
  toggle: () => void;
  choice: () => CaptionChoice;
}

export function createCaptions(copy: PlayerCopy): Captions {
  const overlay = el('p', {
    class:
      'pointer-events-none absolute inset-x-4 bottom-2 mx-auto @min-[40rem]:bottom-24 w-fit max-w-[90%] rounded-lg bg-frame/80 px-3 py-1.5 text-center font-head text-base font-bold whitespace-pre-line text-white sm:text-lg',
    attrs: { 'aria-live': 'polite', hidden: true },
  });
  const labels: Record<CaptionChoice, string> = { en: copy.captionsEn, hi: copy.captionsHi, off: copy.captionsOff };
  let tracks: readonly CaptionTrack[] = [];
  let current: CaptionChoice = 'off';
  let lastText = '';

  const choose = (choice: CaptionChoice, remember: boolean) => {
    current = choice;
    if (remember) savePreference(choice);
    menu.setCurrent(choice);
    lastText = '';
    overlay.hidden = true;
  };
  const menu = createMenu<CaptionChoice>(copy.captions, 'fa-closed-captioning', (choice) => choose(choice, true));

  const render = (ms: number) => {
    const track = tracks.find((item) => item.language === current);
    const text = track ? (activeCue(track.cues, ms)?.text ?? '') : '';
    if (text === lastText) return;
    lastText = text;
    overlay.textContent = text;
    overlay.hidden = text === '';
  };

  const setTracks = (next: readonly CaptionTrack[]) => {
    tracks = next.filter((track) => track.cues.length > 0);
    const available: CaptionLanguage[] = tracks.map((track) => track.language);
    menu.root.hidden = available.length === 0;
    menu.setOptions([...available.map((value) => ({ value, label: labels[value] })), { value: 'off', label: labels.off }], 'off');
    choose(pickCaptionLanguage(available, readPreference(), document.documentElement.lang || 'en'), false);
  };

  const toggle = () => {
    const first = tracks[0];
    if (!first) return;
    choose(current === 'off' ? first.language : 'off', true);
  };

  menu.root.hidden = true;
  return { overlay, menu, setTracks, render, toggle, choice: () => current };
}
