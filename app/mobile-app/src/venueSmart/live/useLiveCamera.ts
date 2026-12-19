import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { logs } from '@duncit/logs';
import {
  VENUE_LIVE_START,
  venueLivePictureUri,
  watchVenueCamera,
  type VenueCameraWatch,
  type VenueLiveView,
} from '@duncit/utils';

import { useAppActive } from '@/hooks/useAppActive';
import { fireAndForget } from '@/utils/fire-and-forget';
import { openLiveConnection } from '@/venueSmart/live/liveConnection';

export interface LiveCamera {
  view: VenueLiveView;
  /** The newest picture, ready for an image; null until one came. */
  picture: string | null;
  /** Ask again after watching ended. */
  again: () => void;
}

/**
 * Watches one camera that runs on another phone, only while this screen is in
 * front and the app is open: leaving it stops the pictures at once, so a
 * forgotten screen never uses the camera phone's battery or data.
 */
export function useLiveCamera(cameraId: string): LiveCamera {
  const isFocused = useIsFocused();
  const appActive = useAppActive();
  const active = isFocused && appActive;
  const [view, setView] = useState<VenueLiveView>(VENUE_LIVE_START);
  const [picture, setPicture] = useState<string | null>(null);
  const watch = useRef<VenueCameraWatch | null>(null);

  useEffect(() => {
    if (!active) return undefined;
    let stopped = false;
    let close = () => undefined as void;
    setView(VENUE_LIVE_START);
    setPicture(null);
    fireAndForget(
      openLiveConnection().then(({ socket, connectLan }) => {
        if (stopped) {
          socket.disconnect();
          return;
        }
        const watching = watchVenueCamera<string>({
          socket,
          cameraId,
          connectLan,
          read: venueLivePictureUri,
          onView: (next) => {
            logs.mobileApp.info('venue-smart', 'live', { ...next });
            setView(next);
          },
          onFrame: setPicture,
        });
        watch.current = watching;
        close = () => {
          watch.current = null;
          watching.stop();
          socket.disconnect();
        };
      }),
    );
    return () => {
      stopped = true;
      close();
    };
  }, [cameraId, active]);

  const again = useCallback(() => watch.current?.again(), []);
  return { view, picture, again };
}
