import { useState } from 'react';
import {
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { crmFormatDuration } from '@duncit/utils';

import { MOBILE, RADII } from '@/constants/design';

const TRACK_HEIGHT = 6;
/** How far a screen reader's swipe up or down moves, in seconds. */
const STEP_SECONDS = 10;
const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

interface Props {
  /** Seconds played. */
  position: number;
  /** Seconds in all; 0 while it is not known, and the bar does nothing. */
  duration: number;
  /** What is being moved through, for screen readers. */
  label: string;
  onSeek: (seconds: number) => void;
  testID: string;
}

/** Where a recording stands: played and total time, and a bar that jumps to wherever it is touched or dragged. */
export function SeekBar({ position, duration, label, onSeek, testID }: Readonly<Props>) {
  const [width, setWidth] = useState(0);
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? Math.min(position, duration);
  const within = (seconds: number) => Math.min(Math.max(seconds, 0), duration);
  const follow = (event: GestureResponderEvent) => {
    if (width > 0 && duration > 0)
      setDragged(within((event.nativeEvent.locationX / width) * duration));
  };
  const drop = () => {
    if (dragged !== null) onSeek(dragged);
    setDragged(null);
  };
  const step = ({ nativeEvent }: AccessibilityActionEvent) => {
    const by = nativeEvent.actionName === 'increment' ? STEP_SECONDS : -STEP_SECONDS;
    if (duration > 0) onSeek(within(position + by));
  };
  const played = crmFormatDuration(shown);
  const total = crmFormatDuration(duration);
  const percent = duration > 0 ? (shown / duration) * 100 : 0;
  return (
    <YStack flex={1}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min: 0,
          max: Math.floor(duration),
          now: Math.floor(shown),
          text: `${played} / ${total}`,
        }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={step}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={follow}
        onResponderMove={follow}
        onResponderRelease={drop}
        onResponderTerminate={() => setDragged(null)}
        style={{ height: MOBILE.touch, justifyContent: 'center' }}
        testID={testID}
      >
        <YStack
          pointerEvents="none"
          height={TRACK_HEIGHT}
          borderRadius={RADII.pill}
          backgroundColor="$borderColor"
          overflow="hidden"
        >
          <YStack
            height={TRACK_HEIGHT}
            width={`${percent}%`}
            backgroundColor="$accentText"
            testID={`${testID}-played`}
          />
        </YStack>
      </View>
      <XStack justifyContent="space-between">
        <Text color="$muted" fontSize="$1" testID={`${testID}-position`}>
          {played}
        </Text>
        <Text color="$muted" fontSize="$1" testID={`${testID}-duration`}>
          {total}
        </Text>
      </XStack>
    </YStack>
  );
}
