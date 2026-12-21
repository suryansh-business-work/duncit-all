import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import {
  toCaptionChoice,
  toTutorialAudioChoice,
  type CaptionChoice,
  type TutorialLanguageCode,
} from '@duncit/utils';

import { getItem, setItem } from '@/services/secure-storage';

/** Where the member's subtitles choice (en / hi / off) is kept between launches. */
export const TUTORIAL_CAPTIONS_KEY = 'duncit.learning_captions';

/** Where the language the member listens in (en / hi) is kept between launches. */
export const TUTORIAL_AUDIO_KEY = 'duncit.learning_audio';

export interface TutorialPlayerPrefs {
  /** The saved subtitles choice, or null when the member never chose (the UI language decides). */
  captions: CaptionChoice | null;
  setCaptions: (choice: CaptionChoice) => void;
  /** The saved audio language, or null when the member never chose. */
  audio: TutorialLanguageCode | null;
  setAudio: (language: TutorialLanguageCode) => void;
  /** Playback speed for every video in the feed this visit. */
  rate: number;
  setRate: (rate: number) => void;
  /** The text over the video opened (topic, title, description) or down to its title. */
  textOpen: boolean;
  setTextOpen: (open: boolean) => void;
}

const warn = (step: string) => (error: unknown) =>
  logs.mobileApp.warn('tutorials', step, { error });

/**
 * The player settings the whole feed shares, like its sound: a swipe to the
 * next tutorial keeps the subtitles, the language, the speed and the text size. mWeb twin: useLearningPlayerPrefs.
 */
export function useTutorialPlayerPrefs(): TutorialPlayerPrefs {
  const [captions, setStoredCaptions] = useState<CaptionChoice | null>(null);
  const [audio, setStoredAudio] = useState<TutorialLanguageCode | null>(null);
  const [rate, setRate] = useState(1);
  const [textOpen, setTextOpen] = useState(false);

  useEffect(() => {
    getItem(TUTORIAL_CAPTIONS_KEY)
      .then((value) => setStoredCaptions(toCaptionChoice(value)))
      .catch(warn('captions-read'));
    getItem(TUTORIAL_AUDIO_KEY)
      .then((value) => setStoredAudio(toTutorialAudioChoice(value)))
      .catch(warn('audio-read'));
  }, []);

  const setCaptions = useCallback((choice: CaptionChoice) => {
    setStoredCaptions(choice);
    setItem(TUTORIAL_CAPTIONS_KEY, choice).catch(warn('captions-save'));
  }, []);

  const setAudio = useCallback((language: TutorialLanguageCode) => {
    setStoredAudio(language);
    setItem(TUTORIAL_AUDIO_KEY, language).catch(warn('audio-save'));
  }, []);

  return { captions, setCaptions, audio, setAudio, rate, setRate, textOpen, setTextOpen };
}
