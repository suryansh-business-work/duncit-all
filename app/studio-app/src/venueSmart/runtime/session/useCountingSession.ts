import { useCallback, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useKeepAwake } from 'expo-keep-awake';
import { logs } from '@duncit/logs';
import {
  useCameraPermission,
  type CameraViewProps,
  type TargetCameraPosition,
} from 'react-native-vision-camera';

import { useAppActive } from '@/hooks/useAppActive';

import { useDetectorModel, useFrameDetector } from '../model/useDetector';
import type { RuntimeCamera } from '../pipeline/cameraConfig';
import { countingStatusOf } from '../pipeline/countingStatus';
import { useCountingCore } from './useCountingCore';

type CameraProps = Pick<
  CameraViewProps,
  | 'isActive'
  | 'device'
  | 'outputs'
  | 'onError'
  | 'onInterruptionStarted'
  | 'onInterruptionEnded'
  | 'onStarted'
>;

/** The permission as the screen shows it: granted, can be asked, or blocked (settings only). */
export type PermissionView = 'granted' | 'asking' | 'denied';

/**
 * Everything one counting run needs, wired together: the camera runs only
 * while this screen is in front and the app is open, the counter lease is
 * held while it runs, each frame goes through the on-device model into the
 * counting pipeline, closed batches go to the outbox, and the screen stays
 * awake. Only counts leave the phone.
 */
export function useCountingSession(camera: RuntimeCamera, token: string) {
  useKeepAwake();
  const isFocused = useIsFocused();
  const appActive = useAppActive();
  const permission = useCameraPermission();
  const [position, setPosition] = useState<TargetCameraPosition>('back');
  const [cameraBusy, setCameraBusy] = useState(false);

  let permissionView: PermissionView = 'denied';
  if (permission.hasPermission) permissionView = 'granted';
  else if (permission.canRequestPermission) permissionView = 'asking';
  const detector = useDetectorModel();
  const canRun = isFocused && appActive && permission.hasPermission && detector.status === 'ready';

  // A camera another app took pauses the counting (the phone path never counts through it).
  const { lease, sync, fps, power, pipeline } = useCountingCore(camera, token, canRun, {
    lost: cameraBusy,
    countThroughLoss: false,
  });
  const output = useFrameDetector(detector.model, fps, pipeline.deliver);

  const busy = useCallback(() => setCameraBusy(true), []);
  const failed = useCallback(
    (error: Error) => {
      logs.mobileApp.warn('venue-smart', 'camera', { message: error.message });
      busy();
    },
    [busy],
  );
  const free = useCallback(() => setCameraBusy(false), []);
  const { retry: retryLease } = lease;
  const retry = useCallback(() => {
    setCameraBusy(false);
    retryLease();
  }, [retryLease]);
  const switchCamera = useCallback(
    () => setPosition((side) => (side === 'back' ? 'front' : 'back')),
    [],
  );

  const cameraProps: CameraProps = {
    isActive: canRun,
    device: position,
    outputs: [output],
    onError: failed,
    onInterruptionStarted: busy,
    onInterruptionEnded: free,
    onStarted: free,
  };

  const status = countingStatusOf({
    lease: lease.lease,
    permission: permissionView,
    model: detector.status,
    cameraBusy,
    running: pipeline.view.running,
  });

  return {
    status,
    view: pipeline.view,
    sync,
    power,
    fps,
    permission: permissionView,
    requestPermission: permission.requestPermission,
    cameraProps,
    retry,
    switchCamera,
  };
}
