import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { venueCameraPurposeLabelKey } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { RootStackParamList } from '@/navigation/types';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import type { LivePublisher } from '../../live/livePublisher';
import type { FramePump } from '../network/framePump';
import type { ReachableCamera } from '../network/networkCamera';
import { useCameraCredentials } from '../network/useCameraCredentials';
import { isReadyToCount } from '../pipeline/cameraConfig';
import { RunningCamera } from './RunningCamera';

interface Props {
  camera: ReachableCamera;
  token: string;
  frames: RtspFramesModule;
  pump: FramePump;
  /** Hands this camera's pictures to whoever watches it live. */
  publisher: LivePublisher | null;
  running: boolean;
  /** False once this phone runs as many cameras as it can. */
  canStart: boolean;
  onStart: () => void;
  onStop: () => void;
}

function Note({ testID, text }: Readonly<{ testID: string; text: string }>) {
  return (
    <Text testID={testID} fontSize={14} color="$muted">
      {text}
    </Text>
  );
}

/**
 * One CCTV camera: its name, then either what it still needs (its door line
 * or table boxes, its password on this phone), its live counting, or a Start
 * button. The password is entered in the camera's own page, on this phone.
 */
export function NetworkCameraRow({ camera, running, canStart, onStart, ...run }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const { accent, onPrimary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const stored = useCameraCredentials(camera.network.host, camera.network.port);
  const testID = `venue-smart-processor-camera-${camera.id}`;
  const what = t(venueCameraPurposeLabelKey(camera.purpose));
  const addPassword = () => navigation.navigate('VenueSmartCamera', { id: camera.id });

  let body;
  if (!isReadyToCount(camera)) {
    body = <Note testID={`${testID}-not-ready`} text={t('venueSmartCameras.processor.notReady')} />;
  } else if (!stored.loaded) {
    body = (
      <Note
        testID={`${testID}-checking`}
        text={t('venueSmartCameras.processor.checkingPassword')}
      />
    );
  } else if (!stored.credentials) {
    body = (
      <YStack gap={8}>
        <Note
          testID={`${testID}-no-password`}
          text={t('venueSmartCameras.processor.needsPassword')}
        />
        <DuncitButton
          testID={`${testID}-add-password`}
          label={t('venueSmartCameras.processor.addPassword')}
          variant="outline"
          onPress={addPassword}
        />
      </YStack>
    );
  } else if (running) {
    body = (
      <RunningCamera
        {...run}
        camera={camera}
        credentials={stored.credentials}
        onFixPassword={addPassword}
      />
    );
  } else {
    body = (
      <XStack gap={12} alignItems="center">
        <Note testID={`${testID}-stopped`} text={t('venueSmartCameras.processor.stopped')} />
        <YStack flex={1} />
        <DuncitButton
          testID={`${testID}-start`}
          label={t('venueSmartCameras.processor.start')}
          icon={<MaterialIcons name="play-arrow" size={20} color={onPrimary} />}
          disabled={!canStart}
          onPress={onStart}
        />
      </XStack>
    );
  }

  return (
    <SurfaceCard testID={testID} gap={12}>
      <XStack gap={12} alignItems="center">
        <MaterialIcons name="videocam" size={24} color={accent} />
        <YStack flex={1} gap={spacing.xs}>
          <Text role="heading" fontSize={16} fontWeight="700" color="$color" numberOfLines={1}>
            {camera.name}
          </Text>
          <Text fontSize={13} color="$muted" numberOfLines={1}>
            {camera.area ? `${what} · ${camera.area}` : what}
          </Text>
        </YStack>
      </XStack>
      {body}
    </SurfaceCard>
  );
}
