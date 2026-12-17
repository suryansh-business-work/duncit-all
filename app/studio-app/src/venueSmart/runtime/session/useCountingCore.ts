import { useEffect, useRef } from 'react';

import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';

import { countsFrames } from '../lease/lease';
import { useCounterLease } from '../lease/useCounterLease';
import { cameraKindOf, startFps, type RuntimeCamera } from '../pipeline/cameraConfig';
import { useCountingPipeline } from '../pipeline/useCountingPipeline';
import { usePowerFps } from '../pipeline/usePowerFps';
import { reportCameraStatus } from '../sync/cameraStatus';
import { useOutboxSync } from '../sync/useOutboxSync';

/** How the pictures' source is doing, as far as the counting needs to know. */
export interface SourceHealth {
  /** Pictures stopped coming: another app took the phone's camera, or a network stream dropped. */
  lost: boolean;
  /**
   * Count on through a loss, so the silence becomes a stream gap the server
   * hears about (a network stream that reconnects by itself). False pauses
   * the counting instead (a phone camera another app took).
   */
  countThroughLoss: boolean;
}

/**
 * The counting every frame source shares — the phone's own camera and a
 * network camera alike: the counter lease while `canRun`, the outbox, the
 * frame rate the battery and the model's pace allow, and venue-vision's
 * pipeline that the source hands each frame's detections to (`deliver`).
 * A lost source is reported LOST while this phone holds the lease.
 */
export function useCountingCore(
  camera: RuntimeCamera,
  token: string,
  canRun: boolean,
  source: SourceHealth,
) {
  const lease = useCounterLease(camera.id, token, canRun);
  const sync = useOutboxSync(camera.id, token, lease.adopt);
  // The model's pace from the last frames sets how hard the phone may work.
  const lastAvgMs = useRef<number | null>(null);
  const { fps, power } = usePowerFps(startFps(camera), cameraKindOf(camera), lastAvgMs.current);
  const counting = canRun && countsFrames(lease.lease) && (source.countThroughLoss || !source.lost);
  const pipeline = useCountingPipeline(camera, fps, counting, sync.add);
  lastAvgMs.current = pipeline.view.avgMs;

  const held = lease.lease === 'held';
  useEffect(() => {
    if (source.lost && held)
      fireAndForget(reportCameraStatus(camera.id, token, VenueCameraStatus.Lost));
  }, [source.lost, held, camera.id, token]);

  return { lease, sync, fps, power, pipeline };
}
