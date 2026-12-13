import { useCallback, useEffect, useState } from 'react';
import { toCaptionChoice, type CaptionChoice } from '@duncit/utils';

/** Where the member's subtitles choice (en / hi / off) is kept between visits. */
export const LEARNING_CAPTIONS_KEY = 'mweb_learning_captions';

export interface LearningPlayerPrefs {
  /** The saved subtitles choice, or null when the member never chose (the UI language decides). */
  captions: CaptionChoice | null;
  setCaptions: (choice: CaptionChoice) => void;
  /** Playback speed for every video in the reel this visit. */
  rate: number;
  setRate: (rate: number) => void;
}

/**
 * The player settings the whole reel shares, like its sound: a swipe to the
 * next video keeps the subtitles and the speed. Native twin: useTutorialPlayerPrefs.
 */
export function useLearningPlayerPrefs(): LearningPlayerPrefs {
  const [captions, setStoredCaptions] = useState<CaptionChoice | null>(null);
  const [rate, setRate] = useState(1);

  // Read after mount: the page also renders on the server, where there is no storage.
  useEffect(() => {
    setStoredCaptions(toCaptionChoice(globalThis.localStorage.getItem(LEARNING_CAPTIONS_KEY)));
  }, []);

  const setCaptions = useCallback((choice: CaptionChoice) => {
    setStoredCaptions(choice);
    globalThis.localStorage.setItem(LEARNING_CAPTIONS_KEY, choice);
  }, []);

  return { captions, setCaptions, rate, setRate };
}
