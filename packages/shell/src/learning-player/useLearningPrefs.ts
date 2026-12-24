import { useCallback, useEffect, useRef, useState } from 'react';
import { loadPrefs, savePrefs, type LearningPrefs } from './learningPrefs';

/** The viewer's saved player settings: read once, written back (to localStorage) whenever one changes. */
export function useLearningPrefs() {
  const [prefs, setPrefs] = useState<LearningPrefs>(() => loadPrefs());
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    savePrefs(prefs);
  }, [prefs]);

  const update = useCallback((patch: Partial<LearningPrefs>) => setPrefs((current) => ({ ...current, ...patch })), []);

  return { prefs, update };
}
