import { useCallback, useEffect, useRef, useState } from 'react';
import { VENUE_LIVE_START, venueLivePictureUri, watchVenueCamera, type VenueCameraWatch, type VenueLiveView } from '@duncit/utils';
import { useSmartHost } from '../../common/host';
import { openLiveSocket, useLiveServer } from './liveServer';
import { usePageVisible } from './usePageVisible';

export interface LiveCamera {
  view: VenueLiveView;
  /** The newest picture, ready for an image; null until one came. */
  picture: string | null;
  /** Ask again after watching ended. */
  again: () => void;
}

/**
 * Watches one camera that runs on a phone at the venue, only while this tab
 * is on screen, so a forgotten tab never uses the camera phone's battery or
 * data. A browser cannot open the phone on the venue's Wi-Fi, so its pictures
 * always come through Duncit.
 */
export function useLiveCamera(cameraId: string): LiveCamera {
  const { logger } = useSmartHost();
  const server = useLiveServer();
  const visible = usePageVisible();
  const [view, setView] = useState<VenueLiveView>(VENUE_LIVE_START);
  const [picture, setPicture] = useState<string | null>(null);
  const watch = useRef<VenueCameraWatch | null>(null);

  useEffect(() => {
    if (!visible) return undefined;
    setView(VENUE_LIVE_START);
    setPicture(null);
    const socket = openLiveSocket(server);
    const watching = watchVenueCamera<string>({
      socket,
      cameraId,
      read: venueLivePictureUri,
      onView: (next) => {
        logger.info('venue-smart', 'live', { ...next });
        setView(next);
      },
      onFrame: setPicture,
    });
    watch.current = watching;
    return () => {
      watch.current = null;
      watching.stop();
      socket.disconnect();
    };
  }, [cameraId, visible, server, logger]);

  const again = useCallback(() => watch.current?.again(), []);
  return { view, picture, again };
}
