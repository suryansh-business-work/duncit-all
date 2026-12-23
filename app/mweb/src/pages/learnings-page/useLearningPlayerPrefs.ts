import { useCallback, useEffect, useState } from 'react';
import { toCaptionChoice, toTutorialAudioChoice, type CaptionChoice, type TutorialLanguageCode } from '@duncit/utils';

/** Where the member's subtitles choice (en / hi / off) is kept between visits. */
export const LEARNING_CAPTIONS_KEY = 'mweb_learning_captions';

/** Where the language the member listens in (en / hi) is kept between visits. */
export const LEARNING_AUDIO_KEY = 'mweb_learning_audio';

export interface LearningPlayerPrefs {
  /** The saved subtitles choice, or null when the member never chose (the UI language decides). */
  captions: CaptionChoice | null;
  setCaptions: (choice: CaptionChoice) => void;
  /** The saved audio language, or null when the member never chose. */
  audio: TutorialLanguageCode | null;
  setAudio: (language: TutorialLanguageCode) => void;
  /** Playback speed for every video in the reel this visit. */
  rate: number;
  setRate: (rate: number) => void;
  /** The text over the video opened (topic, title, description) or down to its title. */
  textOpen: boolean;
  setTextOpen: (open: boolean) => void;
}

/**
 * The player settings the whole reel shares, like its sound: a swipe to the
 * next video keeps the subtitles, the language, the speed and the text size. Native twin: useTutorialPlayerPrefs.
 */
export function useLearningPlayerPrefs(): LearningPlayerPrefs {
  const [captions, setStoredCaptions] = useState<CaptionChoice | null>(null);
  const [audio, setStoredAudio] = useState<TutorialLanguageCode | null>(null);
  const [rate, setRate] = useState(1);
  const [textOpen, setTextOpen] = useState(false);

  // Read after mount: the page also renders on the server, where there is no storage.
  useEffect(() => {
    setStoredCaptions(toCaptionChoice(globalThis.localStorage.getItem(LEARNING_CAPTIONS_KEY)));
    setStoredAudio(toTutorialAudioChoice(globalThis.localStorage.getItem(LEARNING_AUDIO_KEY)));
  }, []);

  const setCaptions = useCallback((choice: CaptionChoice) => {
    setStoredCaptions(choice);
    globalThis.localStorage.setItem(LEARNING_CAPTIONS_KEY, choice);
  }, []);

  const setAudio = useCallback((language: TutorialLanguageCode) => {
    setStoredAudio(language);
    globalThis.localStorage.setItem(LEARNING_AUDIO_KEY, language);
  }, []);

  return { captions, setCaptions, audio, setAudio, rate, setRate, textOpen, setTextOpen };
}
