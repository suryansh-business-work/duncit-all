import { useCallback, useState } from 'react';
import type { LearningLanguage } from './types';

/** Where the viewer's EN | HI choice is remembered between visits. */
export const LANGUAGE_STORAGE_KEY = 'learning.language';

export function readLearningLanguage(): LearningLanguage {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'hi' ? 'hi' : 'en';
  } catch {
    // Storage is blocked (private mode): the choice just is not remembered.
    return 'en';
  }
}

function storeLearningLanguage(language: LearningLanguage): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage is blocked or full: the choice still applies to this visit.
  }
}

/** The language the lists and the player use, remembered from the last visit. */
export function useLearningLanguage(): readonly [LearningLanguage, (language: LearningLanguage) => void] {
  const [language, setLanguage] = useState<LearningLanguage>(readLearningLanguage);
  const choose = useCallback((next: LearningLanguage) => {
    storeLearningLanguage(next);
    setLanguage(next);
  }, []);
  return [language, choose] as const;
}
