import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Runs when the screen comes back into view (from a screen it opened), not
 * when it first opens: its own first read covers that.
 */
export function useReturnFocus(onReturn: () => void) {
  const latest = useRef(onReturn);
  useEffect(() => {
    latest.current = onReturn;
  }, [onReturn]);
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (opened.current) latest.current();
      opened.current = true;
    }, []),
  );
}
