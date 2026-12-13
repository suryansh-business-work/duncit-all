import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { toCaptionChoice, type CaptionChoice } from '@duncit/utils';

import { getItem, setItem } from '@/services/secure-storage';

/** Where the member's subtitles choice (en / hi / off) is kept between launches. */
export const TUTORIAL_CAPTIONS_KEY = 'duncit.learning_captions';

export interface TutorialPlayerPrefs {
  /** The saved subtitles choice, or null when the member never chose (the UI language decides). */
  captions: CaptionChoice | null;
  setCaptions: (choice: CaptionChoice) => void;
  /** Playback speed for every video in the feed this visit. */
  rate: number;
  setRate: (rate: number) => void;
}

const warn = (step: string) => (error: unknown) =>
  logs.mobileApp.warn('tutorials', step, { error });

/**
 * The player settings the whole feed shares, like its sound: a swipe to the
 * next tutorial keeps the subtitles and the speed. mWeb twin: useLearningPlayerPrefs.
 */
export function useTutorialPlayerPrefs(): TutorialPlayerPrefs {
  const [captions, setStoredCaptions] = useState<CaptionChoice | null>(null);
  const [rate, setRate] = useState(1);

  useEffect(() => {
    getItem(TUTORIAL_CAPTIONS_KEY)
      .then((value) => setStoredCaptions(toCaptionChoice(value)))
      .catch(warn('captions-read'));
  }, []);

  const setCaptions = useCallback((choice: CaptionChoice) => {
    setStoredCaptions(choice);
    setItem(TUTORIAL_CAPTIONS_KEY, choice).catch(warn('captions-save'));
  }, []);

  return { captions, setCaptions, rate, setRate };
}
