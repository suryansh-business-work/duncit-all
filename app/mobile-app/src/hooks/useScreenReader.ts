import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { logs } from '@duncit/logs';

/** Whether a screen reader is on — read once, then followed while the screen is open. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (mounted) setOn(enabled);
      })
      .catch((error: unknown) =>
        logs.mobileApp.error('useScreenReader', 'isScreenReaderEnabled', { error }),
      );
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return on;
}
