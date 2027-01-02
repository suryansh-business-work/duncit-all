import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { motion, radii } from '@duncit/auth-tokens';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';

import type { ToastLook, ToastTone } from './look';

/** One beat of the attention loop; three of them stay under five seconds (WCAG 2.2.2). mWeb twin: motionSx. */
const BEAT_MS = 1400;
const BEATS = 3;

/** The card's icon: it hops while a ring spreads from it, then holds still. */
export function RequestIcon({
  tone,
  icon,
}: Readonly<{ tone: ToastTone; icon: ToastLook['icon'] }>) {
  const colors = useThemeColors();
  const fill = colors[tone];
  // The ink on a status fill is the on-semantic colour; the brand fill has its own.
  const ink = tone === 'primary' ? colors.onPrimary : colors.onDanger;
  const reduceMotion = useReduceMotion();
  const beat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) return undefined;
    const run = Animated.sequence([
      Animated.delay(motion.slide),
      Animated.loop(
        Animated.timing(beat, {
          toValue: 1,
          duration: BEAT_MS,
          easing: Easing.bezier(...motion.standard),
          useNativeDriver: true,
        }),
        { iterations: BEATS },
      ),
    ]);
    run.start();
    return () => {
      run.stop();
      beat.setValue(0);
    };
  }, [beat, reduceMotion]);

  const translateY = beat.interpolate({ inputRange: [0, 0.3, 0.6, 1], outputRange: [0, -6, 0, 0] });
  const scale = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] });
  const opacity = beat.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.6, 0] });

  return (
    <Animated.View style={{ transform: [{ translateY }] }} aria-hidden>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            borderWidth: 2,
            borderColor: fill,
            borderRadius: radii.pill,
            opacity,
            transform: [{ scale }],
          },
        ]}
      />
      <YStack
        width={40}
        height={40}
        borderRadius={radii.pill}
        alignItems="center"
        justifyContent="center"
        backgroundColor={`$${tone}`}
      >
        <MaterialIcons name={icon} size={20} color={ink} />
      </YStack>
    </Animated.View>
  );
}
