import { useState } from 'react';
import { VENUE_SMART_FLAGS, venueDeviceCan } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { StackScreen } from '@/components/StackScreen';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { useVenueDevice } from '../../device/deviceSession.store';
import type { DeviceSession } from '../../device/deviceSession';
import { DeviceTabFrame } from '../../device/DeviceTabFrame';
import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';
import { VenueSmartGate } from '@/venueSmart/shared/VenueSmartGate';
import { ProcessorScreen } from '../processor/ProcessorScreen';
import { CameraPicker } from './CameraPicker';
import { CountingPanel } from './CountingPanel';

const TEST_ID = 'venue-smart-runtime';

/** Not paired, not a camera, picking the camera, or counting with it. */
function RuntimeBody({ device }: Readonly<{ device: DeviceSession | null }>) {
  const { t } = useStudioCopy();
  const [cameraId, setCameraId] = useState<string | null>(null);
  // Stopped by hand: the camera waits for a tap instead of starting by itself again.
  const [stopped, setStopped] = useState(false);
  if (!device) {
    return (
      <EmptyState
        testID={`${TEST_ID}-not-paired`}
        icon="phonelink-setup"
        title={t('venueSmartCameras.runtime.notPaired.title')}
        hint={t('venueSmartCameras.runtime.notPaired.hint')}
      />
    );
  }
  if (!venueDeviceCan(device.role, 'CAMERA_REPORT')) {
    return (
      <EmptyState
        testID={`${TEST_ID}-not-camera`}
        icon="videocam-off"
        title={t('venueSmartCameras.runtime.notCamera.title')}
        hint={t('venueSmartCameras.runtime.notCamera.hint')}
      />
    );
  }
  if (cameraId) {
    return (
      <CountingPanel
        key={cameraId}
        cameraId={cameraId}
        token={device.token}
        onStop={() => {
          setStopped(true);
          setCameraId(null);
        }}
      />
    );
  }
  return (
    <CameraPicker
      venueId={device.venueId}
      token={device.token}
      startAlone={!stopped}
      onPick={setCameraId}
    />
  );
}

/**
 * "Use this phone as a camera". On a phone paired as a camera it is the
 * Camera tab: the camera this phone is starts by itself (with several, it asks
 * which one). Anywhere
 * else it says how to pair the phone first (counting needs the phone's own
 * device session, never an owner's sign-in).
 */
export function PhoneCameraScreen() {
  const { t } = useStudioCopy();
  const device = useVenueDevice();
  const isOn = useVenueSmartFlags();
  const title = t('venueSmartCameras.runtime.title');
  // An AI processor's camera work is the venue's CCTV cameras, not its own lens.
  if (device?.role === 'PROCESSOR') return <ProcessorScreen device={device} />;
  const body = (
    <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.PHONE_CAMERAS)}>
      <RuntimeBody device={device} />
    </VenueSmartGate>
  );
  if (device) {
    return (
      <DeviceTabFrame testID={TEST_ID} title={title}>
        {body}
      </DeviceTabFrame>
    );
  }
  return (
    <StackScreen testID={TEST_ID} title={title}>
      {body}
    </StackScreen>
  );
}
