import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { canRetry } from '../pipeline/countingStatus';
import type { RuntimeCamera } from '../pipeline/cameraConfig';
import { useCountingSession } from '../session/useCountingSession';
import { CameraPreview } from './CameraPreview';
import { CountsBoard } from './CountsBoard';
import { PermissionNote } from './PermissionNote';
import { STATUS_COPY } from './statusCopy';
import { SyncNote } from './SyncNote';

interface Props {
  camera: RuntimeCamera;
  token: string;
  onStop: () => void;
}

/**
 * "Use this phone as a camera", while it counts: the state on top in one
 * word, the live picture with the line, the big counts, how the sync goes —
 * and one Stop button. Leaving the screen (or the app) stops the camera too.
 */
export function CountingView({ camera, token, onStop }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const colors = useThemeColors();
  const session = useCountingSession(camera, token);
  const status = STATUS_COPY[session.status];
  return (
    <YStack gap={16} testID="venue-smart-runtime-counting">
      <XStack gap={8} alignItems="center" role="status" aria-live="polite">
        <MaterialIcons name={status.icon} size={18} color={colors[status.tone]} />
        <Text
          testID="venue-smart-runtime-status"
          flex={1}
          fontSize={16}
          fontWeight="700"
          color={`$${status.tone}`}
        >
          {t(status.key)}
        </Text>
      </XStack>
      {session.permission === 'granted' ? (
        <CameraPreview
          camera={camera}
          cameraProps={session.cameraProps}
          tracks={session.view.tracks}
          occupied={session.view.occupied}
        />
      ) : (
        <PermissionNote permission={session.permission} request={session.requestPermission} />
      )}
      {canRetry(session.status) ? (
        <DuncitButton
          testID="venue-smart-runtime-retry"
          label={t('venueSmartCameras.common.retry')}
          variant="outline"
          fullWidth
          onPress={session.retry}
        />
      ) : null}
      <CountsBoard camera={camera} view={session.view} />
      <SyncNote sync={session.sync} power={session.power} fps={session.fps} />
      <DuncitButton
        testID="venue-smart-runtime-stop"
        label={t('venueSmartCameras.runtime.stop')}
        icon={<MaterialIcons name="stop" size={20} color={colors.onDanger} />}
        tone="danger"
        size="lg"
        fullWidth
        onPress={onStop}
      />
      <DuncitButton
        testID="venue-smart-runtime-switch"
        label={t('venueSmartCameras.runtime.switchCamera')}
        icon={<MaterialIcons name="flip-camera-android" size={20} color={colors.color} />}
        variant="ghost"
        fullWidth
        onPress={session.switchCamera}
      />
    </YStack>
  );
}
