import { useCallback, useEffect, useMemo } from 'react';
import { createSynchronizable } from 'react-native-worklets';

import type { LiveDemand, LivePublisher } from './livePublisher';
import type { SharedNumber } from './livePicture';

/** What the frame thread needs to hand out live pictures of the camera it reads. */
export interface LiveTap {
  /** Pictures a second somebody needs; 0 while nobody watches. */
  wanted: SharedNumber;
  last: SharedNumber;
  send: (jpeg: ArrayBuffer) => void;
}

/** Joins this phone's own camera to the live view: the demand goes to the frame thread, its pictures come back. */
export function useLiveTap(
  publisher: LivePublisher | null,
  cameraId: string,
  demand: LiveDemand,
): LiveTap {
  const wanted = useMemo(() => createSynchronizable(0), []);
  const last = useMemo(() => createSynchronizable(0), []);
  useEffect(() => {
    wanted.setBlocking(demand.fps);
  }, [wanted, demand.fps]);
  const send = useCallback(
    (jpeg: ArrayBuffer) => publisher?.picture(cameraId, new Uint8Array(jpeg)),
    [publisher, cameraId],
  );
  return useMemo(() => ({ wanted, last, send }), [wanted, last, send]);
}
