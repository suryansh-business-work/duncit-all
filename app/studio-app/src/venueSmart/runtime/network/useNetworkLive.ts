import { useEffect } from 'react';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import type { LivePublisher } from '../../live/livePublisher';
import { useLiveDemand } from '../../live/useLivePublisher';

/**
 * Offers a running network camera to the live view: while somebody watches it,
 * its newest picture is handed on as often as they need. Answers whether
 * somebody does.
 */
export function useNetworkLive(
  frames: RtspFramesModule,
  publisher: LivePublisher | null,
  cameraId: string,
  streaming: boolean,
): boolean {
  const { watching, fps } = useLiveDemand(streaming ? publisher : null, cameraId);
  useEffect(() => {
    if (!publisher || fps === 0) return undefined;
    const timer = setInterval(() => {
      const jpeg = frames.readJpeg(cameraId);
      if (jpeg) publisher.picture(cameraId, jpeg);
    }, 1000 / fps);
    return () => clearInterval(timer);
  }, [frames, publisher, cameraId, fps]);
  return watching > 0;
}
