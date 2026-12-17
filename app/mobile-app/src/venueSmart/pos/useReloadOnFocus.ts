import { useEffect, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';

import { fireAndForget } from '@/utils/fire-and-forget';

/** Reads again when the screen comes back into view (a bill was paid elsewhere); never on the first view. */
export function useReloadOnFocus(reload: () => Promise<void>) {
  const focused = useIsFocused();
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current) fireAndForget(reload());
    wasFocused.current = focused;
  }, [focused, reload]);
}
