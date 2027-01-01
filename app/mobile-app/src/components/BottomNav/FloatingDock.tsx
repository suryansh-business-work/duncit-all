import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { dock, motion } from '@duncit/auth-tokens';
import { withAlpha } from '@duncit/buttons-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';

const BORDER = 1;

/** The tint behind the open tab; it slides to the next one. */
function Highlight({
  index,
  width,
  testID,
}: Readonly<{ index: number; width: number; testID: string }>) {
  const { accent, background } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const position = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    const run = Animated.timing(position, {
      toValue: index,
      duration: reduceMotion ? 0 : motion.slide,
      easing: Easing.bezier(...motion.spring),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [index, position, reduceMotion]);
  // A dark ground needs a stronger tint to read.
  const dark = Number.parseInt(background.slice(1, 3), 16) < 128;
  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: dock.padding - BORDER,
        bottom: dock.padding - BORDER,
        left: dock.padding - BORDER,
        width,
        borderRadius: dock.pillRadius,
        backgroundColor: withAlpha(accent, dark ? dock.pillAlphaDark : dock.pillAlphaLight),
        transform: [{ translateX: Animated.multiply(position, width) }],
      }}
    />
  );
}

interface Props {
  /** The open tab; -1 marks none. */
  index: number;
  count: number;
  testID: string;
  children: ReactNode;
}

/**
 * The floating, rounded bar at the foot of the app, with a highlight that slides
 * behind the open tab. Its parent places it; mWeb's BottomBar draws the same one.
 */
export function FloatingDock({ index, count, testID, children }: Readonly<Props>) {
  // The bar's own width is what is kept: a tab that registers later (Cart)
  // changes the count without the bar laying out again.
  const [bar, setBar] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setBar(event.nativeEvent.layout.width);
  const width = Math.max(bar - dock.padding * 2, 0) / count;
  return (
    <YStack paddingHorizontal={dock.inset}>
      <XStack
        testID={testID}
        role="tablist"
        onLayout={onLayout}
        height={dock.height}
        paddingHorizontal={dock.padding - BORDER}
        alignItems="center"
        borderRadius={dock.radius}
        borderWidth={BORDER}
        borderColor="$borderColor"
        backgroundColor="$surface"
        shadowColor="#000000"
        shadowOpacity={0.18}
        shadowRadius={16}
        shadowOffset={{ width: 0, height: 8 }}
        elevation={8}
      >
        {index >= 0 && width > 0 ? (
          <Highlight testID={`${testID}-highlight`} index={index} width={width} />
        ) : null}
        {children}
      </XStack>
    </YStack>
  );
}
