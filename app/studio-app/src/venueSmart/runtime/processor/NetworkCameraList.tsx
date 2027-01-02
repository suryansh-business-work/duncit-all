import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { RiseItem } from '@/animations/RiseItem';
import { EmptyState } from '@/components/EmptyState';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { LoadStates } from '@/venueSmart/devices/LoadStates';
import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import type { DeviceSession } from '../../device/deviceSession';
import { isReachable } from '../network/networkCamera';
import { useLivePublisher } from '../../live/useLivePublisher';
import { useFramePump, type PumpModel } from '../network/useFramePump';
import { useNetworkCameras } from '../useRuntimeCameras';
import { LiveLine } from '../screens/LiveLine';
import { NetworkCameraRow } from './NetworkCameraRow';

interface Props {
  device: DeviceSession;
  frames: RtspFramesModule;
  model: PumpModel;
  /** The purposes whose counting is on (a door needs footfall, tables need table monitoring). */
  purposes: readonly string[];
}

/**
 * The CCTV cameras this processor runs, one row each with Start and Stop.
 * Every row that runs takes turns at the one shared model (useFramePump); at
 * most `maxStreams` cameras run at once.
 */
export function NetworkCameraList({ device, frames, model, purposes }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const cameras = useNetworkCameras(device.venueId, device.token);
  const pump = useFramePump(frames, model);
  const [running, setRunning] = useState<readonly string[]>([]);
  // One connection for every camera this phone runs.
  const { publisher, link } = useLivePublisher(device.token, running.length > 0);
  const list = (cameras.data ?? [])
    .filter(isReachable)
    .filter((camera) => purposes.includes(camera.purpose));
  const full = running.length >= frames.maxStreams;
  return (
    <LoadStates state={cameras} testID="venue-smart-processor-cameras">
      {list.length === 0 ? (
        <EmptyState
          testID="venue-smart-processor-empty"
          icon="videocam-off"
          title={t('venueSmartCameras.processor.empty.title')}
          hint={t('venueSmartCameras.processor.empty.hint')}
          actionLabel={t('venueSmartCameras.common.retry')}
          onAction={cameras.retry}
          actionTestID="venue-smart-processor-reload"
        />
      ) : (
        <YStack gap={12}>
          <Text fontSize={13} color="$muted">
            {t('venueSmartCameras.processor.privacy')}
          </Text>
          {running.length > 0 ? <LiveLine link={link} watching={false} /> : null}
          {list.map((camera, index) => (
            <RiseItem key={camera.id} index={index}>
              <NetworkCameraRow
                camera={camera}
                token={device.token}
                frames={frames}
                pump={pump}
                publisher={publisher}
                running={running.includes(camera.id)}
                canStart={!full}
                onStart={() => setRunning((ids) => [...ids, camera.id])}
                onStop={() => setRunning((ids) => ids.filter((id) => id !== camera.id))}
              />
            </RiseItem>
          ))}
          <Text testID="venue-smart-processor-max" fontSize={12} color="$muted">
            {t('venueSmartCameras.processor.maxStreams', { vars: { count: frames.maxStreams } })}
          </Text>
        </YStack>
      )}
    </LoadStates>
  );
}
