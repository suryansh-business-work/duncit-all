import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { logs } from '@duncit/logs';

/**
 * True while the phone's "reduce motion" setting is on, so an animation stays
 * still. Until the setting is read, and when it cannot be read, it is true too:
 * nothing moves that the person may not want moving.
 */
export function useReduceMotion(scope: string): boolean {
  const [still, setStill] = useState(true);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (!cancelled) setStill(reduce);
      })
      .catch((error: unknown) => {
        logs.crmApp.warn(scope, 'reduceMotion', { error });
        if (!cancelled) setStill(true);
      });
    return () => {
      cancelled = true;
    };
  }, [scope]);

  return still;
}
