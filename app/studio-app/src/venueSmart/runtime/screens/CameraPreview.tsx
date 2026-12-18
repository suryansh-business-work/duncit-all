import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Camera, type CameraViewProps } from 'react-native-vision-camera';
import type { Track } from '@duncit/venue-vision';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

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
}

/** The live picture with the door line, the tables and the people being tracked over it. Nothing is recorded. */
export function CameraPreview({ camera, cameraProps, tracks, occupied }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const { soft } = useThemeColors();
  const [size, setSize] = useState<CanvasSize>({ width: 0, height: 0 });
  return (
    <View
      testID="venue-smart-runtime-preview"
      accessible
      accessibilityLabel={t('venueSmartCameras.runtime.preview')}
      onLayout={(event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      style={{
        width: '100%',
        aspectRatio: PREVIEW_ASPECT,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: soft,
      }}
    >
      <Camera
        {...cameraProps}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        mirrorMode="off"
      />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <CountingOverlay size={size} camera={camera} tracks={tracks} occupied={occupied} />
      </View>
    </View>
  );
}
