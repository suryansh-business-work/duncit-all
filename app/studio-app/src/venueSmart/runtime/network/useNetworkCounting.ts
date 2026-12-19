import { useCallback, useEffect, useRef } from 'react';
import { useKeepAwake } from 'expo-keep-awake';

import { useAppActive } from '@/hooks/useAppActive';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import type { CameraCredentials } from '../lan/rtsp';
import { startFps } from '../pipeline/cameraConfig';
import { useCountingCore } from '../session/useCountingCore';
import type { FramePump } from './framePump';
import { streamUrlOf, type ReachableCamera } from './networkCamera';
import { networkStatusOf } from './networkStatus';
import { useRtspStream } from './useRtspStream';

/**
 * One network camera counting on this processor, wired the same way as the
 * phone's own camera: its stream feeds the shared model (`pump`), the model's
 * numbers go into the same counting core (lease, pipeline, outbox), and the
 * screen stays awake. A dropped stream keeps the counting going, so its
 * silence is reported as a stream gap once pictures come back; a stream that
 * waits for the staff (a wrong password) gives the lease back.
 */
export function useNetworkCounting(
  camera: ReachableCamera,
  token: string,
  credentials: CameraCredentials,
  frames: RtspFramesModule,
  pump: FramePump,
) {
  useKeepAwake();
  const appActive = useAppActive();
  const fpsNow = useRef(startFps(camera));
  const stream = useRtspStream(
    frames,
    camera.id,
    streamUrlOf(camera),
    credentials,
    appActive,
    fpsNow.current,
  );
  const lost = stream.state === 'reconnecting' || stream.state === 'error';
  const { lease, sync, fps, power, pipeline } = useCountingCore(
    camera,
    token,
    appActive && stream.state !== 'error',
    { lost, countThroughLoss: true },
  );
  fpsNow.current = fps;

  // The pump reads the latest rate and counting on each turn (they change between renders).
  const live = useRef({ fps, deliver: pipeline.deliver });
  live.current = { fps, deliver: pipeline.deliver };
  const streaming = stream.state === 'streaming';
  useEffect(() => {
    if (!streaming) return undefined;
    pump.add({
      id: camera.id,
      fps: () => live.current.fps,
      deliver: (outputs, at, ms) => live.current.deliver(outputs, at, ms),
    });
    return () => pump.remove(camera.id);
  }, [pump, camera.id, streaming]);

  const { retry: retryStream } = stream;
  const { retry: retryLease } = lease;
  const retry = useCallback(() => {
    retryStream();
    retryLease();
  }, [retryStream, retryLease]);

  return {
    status: networkStatusOf(lease.lease, stream.state),
    problem: stream.problem,
    /** Pictures are coming from the camera. */
    streaming,
    view: pipeline.view,
    sync,
    power,
    retry,
  };
}
