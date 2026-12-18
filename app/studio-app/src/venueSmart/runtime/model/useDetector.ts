import { useCallback, useEffect, useMemo } from 'react';
import {
  useTensorflowModel,
  type TensorflowModelDelegate,
  type TfliteModel,
} from 'react-native-fast-tflite';
import { useFrameOutput, type CameraFrameOutput, type Frame } from 'react-native-vision-camera';
import { createSynchronizable, scheduleOnRN } from 'react-native-worklets';
import { logs } from '@duncit/logs';
import type { VisionFps } from '@duncit/venue-vision';

import { detectFrame } from './detectFrame';
import { MODEL_ASSET } from './modelAsset';
import { isSupportedModel } from './modelSpec';
import type { DetectorOutputs } from './outputs';

export type ModelStatus = 'loading' | 'ready' | 'failed';

/** What the frame thread hands back for one frame the model ran on. */
export type OnDetections = (outputs: DetectorOutputs, at: number, ms: number) => void;

/** A small RGB stream is plenty for a 320×320 model, and cheap to read. */
const FRAME_SIZE = { width: 640, height: 480 };

/** The model's file on the phone, on the CPU (works on every phone; no GPU delegate to fail). */
const NO_DELEGATES: TensorflowModelDelegate[] = [];

const reportFrameError = (message: string) =>
  logs.mobileApp.warn('venue-smart', 'frame', { message });

/** The loaded detector, once it is the model this runtime was built for. */
export interface DetectorModel {
  status: ModelStatus;
  model: TfliteModel | undefined;
}

/** Loads the bundled person detector on this phone (no download, no internet). */
export function useDetectorModel(): DetectorModel {
  const plugin = useTensorflowModel(MODEL_ASSET, NO_DELEGATES);
  const model =
    plugin.state === 'loaded' && isSupportedModel(plugin.model) ? plugin.model : undefined;
  let status: ModelStatus = 'failed';
  if (plugin.state === 'loading') status = 'loading';
  else if (model) status = 'ready';

  useEffect(() => {
    if (status === 'failed')
      logs.mobileApp.warn('venue-smart', 'modelLoad', { state: plugin.state });
  }, [status, plugin.state]);

  return { status, model };
}

/**
 * A camera frame output whose frames run through the person detector on the
 * camera's own thread, at most `fps` times a second. Only the model's few
 * numbers come back to JS; each frame is disposed as soon as it was read.
 */
export function useFrameDetector(
  model: TfliteModel | undefined,
  fps: VisionFps,
  onDetections: OnDetections,
): CameraFrameOutput {
  const clock = useMemo(() => createSynchronizable(0), []);

  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      try {
        const result = model ? detectFrame(frame, model, clock, fps, Date.now) : null;
        if (result) scheduleOnRN(onDetections, result.outputs, result.at, result.ms);
      } catch (error) {
        scheduleOnRN(reportFrameError, error instanceof Error ? error.message : 'unknown');
      } finally {
        frame.dispose();
      }
    },
    [model, clock, fps, onDetections],
  );

  return useFrameOutput({
    pixelFormat: 'rgb',
    targetResolution: FRAME_SIZE,
    // Upright pixels, so the boxes line up with the door line drawn on the preview.
    enablePhysicalBufferRotation: true,
    onFrame,
  });
}
