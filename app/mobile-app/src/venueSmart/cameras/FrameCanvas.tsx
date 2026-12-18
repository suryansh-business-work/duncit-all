import { useRef, useState, type ReactNode } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { clampToFrame, type VenueFramePoint as Point } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';

export interface CanvasSize {
  width: number;
  height: number;
}

interface Props {
  testID: string;
  /** What the drag draws, for a screen reader. */
  label: string;
  /** Under the drawing while no still from the camera is available. */
  placeholder: string;
  /** Each move of a drag, from where it began; `done` on release. */
  onDraw: (from: Point, to: Point, done: boolean) => void;
  /** The drawing over the frame, in pixels of the measured canvas. */
  children: (size: CanvasSize) => ReactNode;
}

/**
 * The camera's picture as a 16:9 board to draw on with one finger: press where
 * the line or the box starts and drag to where it ends. Points reach the
 * caller in fractions of the picture (0 to 1), as the server stores them. The
 * picture itself stays on the phone that runs the camera, so the board shows a
 * calm placeholder.
 */
export function FrameCanvas({ testID, label, placeholder, onDraw, children }: Readonly<Props>) {
  const { soft, muted } = useThemeColors();
  const [size, setSize] = useState<CanvasSize>({ width: 0, height: 0 });
  const from = useRef<Point | null>(null);

  const toPoint = (event: GestureResponderEvent): Point => ({
    x: clampToFrame(event.nativeEvent.locationX / size.width),
    y: clampToFrame(event.nativeEvent.locationY / size.height),
  });
  const drawTo = (event: GestureResponderEvent, done: boolean) => {
    // Set only once the board was measured, so the fractions below are real.
    if (!from.current) return;
    onDraw(from.current, toPoint(event), done);
  };

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={label}
      onLayout={(event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(event) => {
        from.current = size.width === 0 ? null : toPoint(event);
      }}
      onResponderMove={(event) => drawTo(event, false)}
      onResponderRelease={(event) => drawTo(event, true)}
      style={{
        width: '100%',
        aspectRatio: 16 / 9,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: soft,
      }}
    >
      <YStack
        pointerEvents="none"
        flex={1}
        alignItems="center"
        justifyContent="center"
        gap={6}
        padding={16}
      >
        <MaterialIcons name="videocam" size={32} color={muted} />
        <Text fontSize={12} color="$muted" textAlign="center">
          {placeholder}
        </Text>
      </YStack>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      >
        {children(size)}
      </View>
    </View>
  );
}
