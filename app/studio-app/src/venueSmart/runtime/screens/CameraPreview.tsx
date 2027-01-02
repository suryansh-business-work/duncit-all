import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Camera, type CameraViewProps } from 'react-native-vision-camera';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { Track } from '@duncit/venue-vision';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { CanvasSize } from '@/venueSmart/cameras/FrameCanvas';
import type { RuntimeCamera } from '../pipeline/cameraConfig';
import { CountingOverlay } from './CountingOverlay';

/** The frames the model reads are 640×480 turned upright: the preview keeps that shape so the drawing lines up. */
const PREVIEW_ASPECT = 3 / 4;

interface Props {
  camera: RuntimeCamera;
  cameraProps: CameraViewProps;
  tracks: readonly Track[];
  occupied: readonly string[];
  /** Opens the camera afresh when it changes. */
  attempt: number;
  onSwitch: () => void;
}

/** The live picture with the door line, the tables and the people being tracked over it, and the button to the other camera. Nothing is recorded. */
export function CameraPreview({
  camera,
  cameraProps,
  tracks,
  occupied,
  attempt,
  onSwitch,
}: Readonly<Props>) {
  const { t } = useStudioCopy();
  const { soft, color } = useThemeColors();
  const [size, setSize] = useState<CanvasSize>({ width: 0, height: 0 });
  return (
    <View
      testID="venue-smart-runtime-preview"
      onLayout={(event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      style={{
        width: '100%',
        aspectRatio: PREVIEW_ASPECT,
        borderRadius: radii.xs,
        overflow: 'hidden',
        backgroundColor: soft,
      }}
    >
      <View
        accessible
        accessibilityLabel={t('venueSmartCameras.runtime.preview')}
        style={StyleSheet.absoluteFill}
      >
        <Camera
          key={attempt}
          {...cameraProps}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          mirrorMode="off"
        />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <CountingOverlay size={size} camera={camera} tracks={tracks} occupied={occupied} />
        </View>
      </View>
      <YStack
        testID="venue-smart-runtime-switch"
        role="button"
        aria-label={t('venueSmartCameras.runtime.switchCamera')}
        tabIndex={0}
        onPress={onSwitch}
        pressStyle={PRESS_STYLE.surface}
        position="absolute"
        top={10}
        right={10}
        width={48}
        height={48}
        borderRadius={24}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$surface"
      >
        <MaterialIcons name="flip-camera-android" size={24} color={color} />
      </YStack>
    </View>
  );
}
