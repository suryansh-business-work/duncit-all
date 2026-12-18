import { useEffect } from 'react';
import { AppState } from 'react-native';
import { VENUE_DEVICE_HEARTBEAT_MS } from '@duncit/utils';

import { fireAndForget } from '@/utils/fire-and-forget';

import { useDeviceSessionStore } from './deviceSession.store';
import { sendHeartbeat } from './heartbeat';

/**
 * Keeps the paired device's heartbeat going: once on start, then every minute
 * (VENUE_DEVICE_HEARTBEAT_MS; the owner's list calls a device online for three)
 * while the app is in the foreground. Back in the foreground it beats at once.
 */
export function useDeviceHeartbeat(): void {
  const paired = useDeviceSessionStore((s) => s.session !== null);

  useEffect(() => {
    if (!paired) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const beat = () => fireAndForget(sendHeartbeat());
    const resume = () => {
      if (timer) return;
      beat();
      timer = setInterval(beat, VENUE_DEVICE_HEARTBEAT_MS);
    };
    const pause = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    resume();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') resume();
      else pause();
    });
    return () => {
      pause();
      subscription.remove();
    };
  }, [paired]);
}
