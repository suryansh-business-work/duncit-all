import { VENUE_SMART_FLAGS, venueCameraPurposes } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { LoadingIndicator } from '@/components/LoadingIndicator';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';
import { VenueSmartGate } from '@/venueSmart/shared/VenueSmartGate';
import {
  rtspFramesOnThisPhone,
  type RtspFramesModule,
} from '../../../../modules/venue-rtsp-frames';
import type { DeviceSession } from '../../device/deviceSession';
import { DeviceTabFrame } from '../../device/DeviceTabFrame';
import { useDetectorModel } from '../model/useDetector';
import { NetworkCameraList } from './NetworkCameraList';

const TEST_ID = 'venue-smart-processor';

interface BodyProps {
  device: DeviceSession;
  purposes: readonly string[];
}

/** The model first (bundled, no download), then the cameras. */
function WithModel({ frames, ...rest }: Readonly<BodyProps & { frames: RtspFramesModule }>) {
  const { t } = useStudioCopy();
  const detector = useDetectorModel();
  if (detector.status === 'loading') {
    return (
      <LoadingIndicator
        testID={`${TEST_ID}-model-loading`}
        label={t('venueSmartCameras.processor.loading')}
      />
    );
  }
  if (!detector.model) {
    return (
      <EmptyState
        testID={`${TEST_ID}-model-failed`}
        icon="error-outline"
        title={t('venueSmartCameras.processor.modelFailed')}
        actionLabel={t('venueSmartCameras.common.retry')}
        onAction={detector.reload}
        actionTestID={`${TEST_ID}-model-retry`}
      />
    );
  }
  return <NetworkCameraList {...rest} frames={frames} model={detector.model} />;
}

/** Only an Android phone opens camera streams (the native decoder is Android's media3). */
function ProcessorBody(props: Readonly<BodyProps>) {
  const { t } = useStudioCopy();
  const frames = rtspFramesOnThisPhone();
  if (frames) return <WithModel {...props} frames={frames} />;
  return (
    <EmptyState
      testID={`${TEST_ID}-android-only`}
      icon="phone-android"
      title={t('venueSmartCameras.processor.androidOnly.title')}
      hint={t('venueSmartCameras.processor.androidOnly.hint')}
    />
  );
}

/**
 * An AI processor's Camera tab: the venue's CCTV cameras the owner gave this
 * phone, each counted on the phone itself from its own network stream. Open
 * while network cameras and door or table counting are on.
 */
export function ProcessorScreen({ device }: Readonly<{ device: DeviceSession }>) {
  const { t } = useStudioCopy();
  const isOn = useVenueSmartFlags();
  const purposes = venueCameraPurposes(isOn);
  return (
    <DeviceTabFrame testID={TEST_ID} title={t('venueSmartCameras.processor.title')}>
      <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.NETWORK_CAMERAS) && purposes.length > 0}>
        <ProcessorBody device={device} purposes={purposes} />
      </VenueSmartGate>
    </DeviceTabFrame>
  );
}
