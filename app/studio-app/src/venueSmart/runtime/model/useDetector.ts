import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TfliteModel } from 'react-native-fast-tflite';
import {
  HybridFrameConverter,
  useFrameOutput,
  type CameraFrameOutput,
  type Frame,
} from 'react-native-vision-camera';
import { createSynchronizable, scheduleOnRN } from 'react-native-worklets';
import { logs } from '@duncit/logs';
import type { VisionFps } from '@duncit/venue-vision';

import { toErrorMessage } from '@/utils/errors';

import type { LiveTap } from '../../live/useLiveTap';
import { loadDetector } from './loadDetector';
import type { DetectorOutputs } from './outputs';
import { readFrame } from './readFrame';

export type ModelStatus = 'loading' | 'ready' | 'failed';

/** What the frame thread hands back for one frame the model ran on. */
export type OnDetections = (outputs: DetectorOutputs, at: number, ms: number) => void;

/** A small RGB stream is plenty for a 320×320 model, and cheap to read. */
const FRAME_SIZE = { width: 640, height: 480 };

/** A frame that comes while the model is busy is meant to be skipped: nothing to say about it. */
const skipFrame = () => undefined;

const reportFrameError = (message: string) =>
  logs.mobileApp.warn('venue-smart', 'frame', { message });

/** The loaded detector, once it is the model this runtime was built for. */
export interface DetectorModel {
  status: ModelStatus;
  model: TfliteModel | undefined;
  /** Loads it again after it failed. */
  reload: () => void;
}

/** The bundled person detector, loaded on this phone when a camera screen opens. */
export function useDetectorModel(): DetectorModel {
  const [model, setModel] = useState<TfliteModel>();
  const [status, setStatus] = useState<ModelStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setStatus('loading');
    loadDetector()
      .then((loaded) => {
        if (!live) return;
        setModel(loaded);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('venue-smart', 'modelLoad', { message: toErrorMessage(error) });
        if (live) setStatus('failed');
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  return { status, model, reload };
}

/**
 * A camera frame output whose frames run through the person detector on the
 * camera's own thread, at most `fps` times a second. Only the model's few
 * numbers come back to JS; each frame is disposed as soon as it was read.
 * While somebody watches this camera live, `tap` also gets a picture now and
 * then, whether the model is there or not.
 */
export function useFrameDetector(
  model: TfliteModel | undefined,
  fps: VisionFps,
  onDetections: OnDetections,
  tap: LiveTap,
): CameraFrameOutput {
  const clock = useMemo(() => createSynchronizable(0), []);

  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      const { send } = tap;
      const job = {
        model,
        fps,
        clock,
        tap,
        onPicture: (jpeg: ArrayBuffer) => scheduleOnRN(send, jpeg),
        onDetections: (outputs: DetectorOutputs, at: number, ms: number) =>
          scheduleOnRN(onDetections, outputs, at, ms),
      };
      try {
        readFrame(frame, HybridFrameConverter, job, Date.now);
      } catch (error) {
        scheduleOnRN(reportFrameError, error instanceof Error ? error.message : 'unknown');
      } finally {
        frame.dispose();
      }
    },
    [model, clock, fps, onDetections, tap],
  );

  return useFrameOutput({
    pixelFormat: 'rgb',
    targetResolution: FRAME_SIZE,
    // Upright pixels, so the boxes line up with the door line drawn on the preview.
    enablePhysicalBufferRotation: true,
    onFrame,
    onFrameDropped: skipFrame,
  });
}
