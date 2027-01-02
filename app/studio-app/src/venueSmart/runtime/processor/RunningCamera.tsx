import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import type { LivePublisher } from '../../live/livePublisher';
import type { CameraCredentials } from '../lan/rtsp';
import type { FramePump } from '../network/framePump';
import type { ReachableCamera } from '../network/networkCamera';
import { canTryAgain, NETWORK_STATUS_COPY, STREAM_PROBLEM_KEY } from '../network/networkStatus';
import { useNetworkCounting } from '../network/useNetworkCounting';
import { useNetworkLive } from '../network/useNetworkLive';
import { CountsBoard } from '../screens/CountsBoard';
import { SyncNote } from '../screens/SyncNote';

interface Props {
  camera: ReachableCamera;
  token: string;
  credentials: CameraCredentials;
  frames: RtspFramesModule;
  pump: FramePump;
  publisher: LivePublisher | null;
  onStop: () => void;
  /** Opens the camera's page to put its password right on this phone. */
  onFixPassword: () => void;
}

/**
 * A CCTV camera while it counts: its state in a few words (and why it is not
 * counting, with the one thing to do), the running counts, how the sync goes,
 * and Stop. Unmounting it stops the stream and gives the counter back.
 */
export function RunningCamera({
  camera,
  token,
  credentials,
  frames,
  pump,
  publisher,
  onStop,
  onFixPassword,
}: Readonly<Props>) {
  const { t } = useStudioCopy();
  const colors = useThemeColors();
  const counting = useNetworkCounting(camera, token, credentials, frames, pump);
  const watching = useNetworkLive(frames, publisher, camera.id, counting.streaming);
  const status = NETWORK_STATUS_COPY[counting.status];
  const testID = `venue-smart-processor-camera-${camera.id}`;
  // Why it is not counting, while that is the news (a stream that came back has none).
  const problem =
    counting.status === 'error' || counting.status === 'reconnecting' ? counting.problem : null;
  return (
    <YStack gap={12}>
      <XStack gap={8} alignItems="center" role="status" aria-live="polite">
        <MaterialIcons name={status.icon} size={18} color={colors[status.tone]} />
        <Text
          testID={`${testID}-status`}
          flex={1}
          fontSize={15}
          fontWeight="700"
          color={`$${status.tone}`}
        >
          {t(status.key)}
        </Text>
      </XStack>
      {problem ? (
        <Text testID={`${testID}-problem`} fontSize={14} color="$color" role="alert">
          {t(STREAM_PROBLEM_KEY[problem])}
        </Text>
      ) : null}
      {problem === 'authFailed' ? (
        <DuncitButton
          testID={`${testID}-fix-password`}
          label={t('venueSmartCameras.processor.addPassword')}
          variant="outline"
          onPress={onFixPassword}
        />
      ) : null}
      {canTryAgain(counting.status, counting.problem) ? (
        <DuncitButton
          testID={`${testID}-retry`}
          label={t('venueSmartCameras.common.retry')}
          variant="outline"
          onPress={counting.retry}
        />
      ) : null}
      {watching ? (
        <Text testID={`${testID}-watching`} role="status" fontSize={14} color="$color">
          {t('venueSmartCameras.live.watching')}
        </Text>
      ) : null}
      <CountsBoard camera={camera} view={counting.view} />
      <SyncNote sync={counting.sync} power={counting.power} />
      <DuncitButton
        testID={`${testID}-stop`}
        label={t('venueSmartCameras.processor.stop')}
        icon={<MaterialIcons name="stop" size={20} color={colors.danger} />}
        variant="outline"
        tone="danger"
        fullWidth
        onPress={onStop}
      />
    </YStack>
  );
}
