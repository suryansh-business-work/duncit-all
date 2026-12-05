import { useCallback, useState } from 'react';
import { DICTATION_MODE_STORAGE_KEY, parseDictationMode, type DictationMode } from '@duncit/utils';

/** The choice saved on this browser, or the default. */
function saved(): DictationMode {
  try {
    return parseDictationMode(globalThis.localStorage?.getItem(DICTATION_MODE_STORAGE_KEY));
  } catch {
    // Storage is blocked (private mode, a strict policy): the mic starts on the default.
    return parseDictationMode(null);
  }
}

/**
 * How the mic makes its words, remembered on this browser so every chat box
 * (Intel, Ask Duncit) opens the way the person last chose. The native app keeps
 * the same choice in its secure store.
 */
export function useDictationMode(): [DictationMode, (mode: DictationMode) => void] {
  const [mode, setState] = useState<DictationMode>(saved);
  const setMode = useCallback((next: DictationMode) => {
    setState(next);
    try {
      globalThis.localStorage?.setItem(DICTATION_MODE_STORAGE_KEY, next);
    } catch {
      // Storage is blocked: the choice still holds until the page is closed.
    }
  }, []);
  return [mode, setMode];
}
