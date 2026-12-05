import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_DICTATION_MODE,
  DICTATION_MODE_STORAGE_KEY,
  parseDictationMode,
  type DictationMode,
} from '@duncit/utils';
import { logs } from '@duncit/logs';

import { getItem, setItem } from '@/services/secure-storage';

/**
 * How the mic makes its words, remembered on this phone — the twin of the web's
 * useDictationMode, under the same storage key.
 */
export function useDictationMode(): [DictationMode, (mode: DictationMode) => void] {
  const [mode, setState] = useState<DictationMode>(DEFAULT_DICTATION_MODE);
  /** A choice made before the saved one was read wins over it. */
  const chosen = useRef(false);

  useEffect(() => {
    let alive = true;
    getItem(DICTATION_MODE_STORAGE_KEY)
      .then((raw) => {
        if (alive && !chosen.current) setState(parseDictationMode(raw));
      })
      .catch((error: unknown) =>
        logs.mobileApp.warn('ask-duncit', 'dictation-mode-read', { error }),
      );
    return () => {
      alive = false;
    };
  }, []);

  const setMode = useCallback((next: DictationMode) => {
    chosen.current = true;
    setState(next);
    // The choice holds for this session even when the store refuses it.
    setItem(DICTATION_MODE_STORAGE_KEY, next).catch((error: unknown) =>
      logs.mobileApp.warn('ask-duncit', 'dictation-mode-save', { error }),
    );
  }, []);

  return [mode, setMode];
}
