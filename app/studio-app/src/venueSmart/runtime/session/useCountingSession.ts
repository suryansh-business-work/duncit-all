import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useKeepAwake } from 'expo-keep-awake';
import { logs } from '@duncit/logs';
import {
  useCameraPermission,
  type CameraViewProps,
  type TargetCameraPosition,
} from 'react-native-vision-camera';

import { useAppActive } from '@/hooks/useAppActive';
import { fireAndForget } from '@/utils/fire-and-forget';

import { useLiveDemand, useLivePublisher } from '../../live/useLivePublisher';
import { useLiveTap } from '../../live/useLiveTap';
import { useDetectorModel, useFrameDetector } from '../model/useDetector';
import { isReadyToCount, type RuntimeCamera } from '../pipeline/cameraConfig';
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
 * Everything one camera phone needs, wired together. The camera runs whenever
 * this screen is in front and the app is open — it waits for nothing else, so
 * the picture is there (and can be watched live) even while the counting model
 * loads or the door line is not drawn yet. Counting joins as soon as it can:
 * it takes the counter lease, runs each frame through the on-device model into
 * the counting pipeline and puts closed batches in the outbox. The screen
 * stays awake. Only counts are ever saved.
 */
export function useCountingSession(camera: RuntimeCamera, token: string) {
  useKeepAwake();
  const isFocused = useIsFocused();
  const appActive = useAppActive();
  const permission = useCameraPermission();
  const [position, setPosition] = useState<TargetCameraPosition>('back');
  const [cameraBusy, setCameraBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  let permissionView: PermissionView = 'denied';
  if (permission.hasPermission) permissionView = 'granted';
  else if (permission.canRequestPermission) permissionView = 'asking';
  const filming = isFocused && appActive && permission.hasPermission;
  const detector = useDetectorModel();
  const setUp = isReadyToCount(camera);
  const canRun = filming && setUp && detector.status === 'ready';

  // The phone asks by itself, once: nobody should have to find a button to see the camera.
  const asked = useRef(false);
  const { requestPermission } = permission;
  const mayAsk = isFocused && appActive && permission.canRequestPermission;
  useEffect(() => {
    if (!mayAsk || asked.current) return;
    asked.current = true;
    fireAndForget(requestPermission());
  }, [mayAsk, requestPermission]);

  // A camera another app took pauses the counting (the phone path never counts through it).
  const { lease, sync, fps, power, pipeline } = useCountingCore(camera, token, canRun, {
    lost: cameraBusy,
    countThroughLoss: false,
  });
  const { publisher, link } = useLivePublisher(token, filming);
  const demand = useLiveDemand(publisher, camera.id);
  const tap = useLiveTap(publisher, camera.id, demand);
  const output = useFrameDetector(detector.model, fps, pipeline.deliver, tap);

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
  const { reload, status: modelStatus } = detector;
  const retry = useCallback(() => {
    setCameraBusy(false);
    setAttempt((count) => count + 1);
    if (modelStatus === 'failed') reload();
    retryLease();
  }, [retryLease, reload, modelStatus]);
  const switchCamera = useCallback(
    () => setPosition((side) => (side === 'back' ? 'front' : 'back')),
    [],
  );

  const cameraProps: CameraProps = {
    isActive: filming,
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
    setUp,
    running: pipeline.view.running,
  });

  return {
    status,
    view: pipeline.view,
    sync,
    power,
    permission: permissionView,
    requestPermission,
    link,
    watching: demand.watching > 0,
    cameraProps,
    /** Changes with each "Try again": the camera is opened afresh. */
    attempt,
    retry,
    switchCamera,
  };
}
