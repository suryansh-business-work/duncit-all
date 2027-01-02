import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { radii, spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { canRetry } from '../pipeline/countingStatus';
import type { RuntimeCamera } from '../pipeline/cameraConfig';
import { useCountingSession } from '../session/useCountingSession';
import { CameraPreview } from './CameraPreview';
import { CountsBoard } from './CountsBoard';
import { LiveLine } from './LiveLine';
import { PermissionNote } from './PermissionNote';
import { STATUS_COPY } from './statusCopy';
import { SyncNote } from './SyncNote';

interface Props {
  camera: RuntimeCamera;
  token: string;
  onStop: () => void;
}

/**
 * "Use this phone as a camera", while it runs: the state on top in a few
 * words, the live picture with the line, how it can be watched, the big counts
 * (or what is still missing before it counts) and one Stop button. Leaving the
 * screen (or the app) stops the camera too.
 */
export function CountingView({ camera, token, onStop }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const colors = useThemeColors();
  const session = useCountingSession(camera, token);
  const status = STATUS_COPY[session.status];
  return (
    <YStack gap={16} testID="venue-smart-runtime-counting">
      <XStack
        testID="venue-smart-runtime-status-pill"
        alignSelf="flex-start"
        maxWidth="100%"
        gap={spacing.sm}
        alignItems="center"
        paddingHorizontal={spacing.md}
        paddingVertical={spacing.sm}
        borderRadius={radii.pill}
        backgroundColor="$soft"
        role="status"
        aria-live="polite"
      >
        <MaterialIcons name={status.icon} size={14} color={colors[status.tone]} />
        <Text
          testID="venue-smart-runtime-status"
          flexShrink={1}
          fontSize={14}
          fontWeight="700"
          color="$color"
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
          attempt={session.attempt}
          onSwitch={session.switchCamera}
        />
      ) : (
        <PermissionNote permission={session.permission} request={session.requestPermission} />
      )}
      {session.permission === 'granted' ? (
        <LiveLine link={session.link} watching={session.watching} />
      ) : null}
      {canRetry(session.status) ? (
        <DuncitButton
          testID="venue-smart-runtime-retry"
          label={t('venueSmartCameras.common.retry')}
          variant="outline"
          fullWidth
          onPress={session.retry}
        />
      ) : null}
      {session.status === 'notSetUp' ? (
        <SurfaceCard testID="venue-smart-runtime-not-ready" gap={spacing.sm}>
          <Text fontSize={16} fontWeight="700" color="$color">
            {t('venueSmartCameras.runtime.notReady.title')}
          </Text>
          <Text fontSize={14} color="$muted">
            {t('venueSmartCameras.runtime.notReady.hint')}
          </Text>
        </SurfaceCard>
      ) : (
        <CountsBoard camera={camera} view={session.view} />
      )}
      <SyncNote sync={session.sync} power={session.power} />
      <DuncitButton
        testID="venue-smart-runtime-stop"
        label={t('venueSmartCameras.runtime.stop')}
        icon={<MaterialIcons name="stop" size={20} color={colors.danger} />}
        variant="outline"
        tone="danger"
        size="lg"
        fullWidth
        onPress={onStop}
      />
    </YStack>
  );
}
