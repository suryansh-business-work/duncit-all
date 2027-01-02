import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text, type TextProps } from 'tamagui';
import { motion } from '@duncit/auth-tokens';
import { rollingColumns, type RollingColumn } from '@duncit/utils';

import { useReduceMotion } from '@/hooks/useReduceMotion';

const STRIP = Array.from({ length: 10 }, (_, digit) => digit).join('\n');

interface Look {
  fontSize: number;
  fontWeight: TextProps['fontWeight'];
  color: TextProps['color'];
  /** One digit's height, and how far the strip moves per digit. */
  lineHeight: number;
}

function Column({
  column,
  look,
  progress,
}: Readonly<{ column: RollingColumn; look: Look; progress: Animated.Value }>) {
  const { lineHeight } = look;
  if (column.to === null) {
    return (
      <Text {...look} style={styles.tabular}>
        {column.char}
      </Text>
    );
  }
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-(column.from as number) * lineHeight, -column.to * lineHeight],
  });
  return (
    <View style={[styles.column, { height: lineHeight }]}>
      {/* Holds the column at the width of the digit it lands on. */}
      <Text {...look} style={styles.tabular} opacity={0}>
        {column.char}
      </Text>
      <Animated.View style={[styles.strip, { transform: [{ translateY }] }]}>
        <Text {...look} style={styles.tabular} textAlign="center">
          {STRIP}
        </Text>
      </Animated.View>
    </View>
  );
}

/**
 * A figure whose digits roll into place, on first sight and on each change. The
 * real text is always there (hidden while the digits move), so layout and screen
 * readers never wait on it. mWeb twin: components/motion/RollingNumber.
 */
export function RollingNumber({
  value,
  testID,
  ...look
}: Readonly<Look & { value: string; testID?: string }>) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [state, setState] = useState({ value, from: '', done: false });
  if (state.value !== value) setState({ value, from: state.value, done: false });
  const rolling = !reduceMotion && !state.done;

  useEffect(() => {
    if (!rolling) return undefined;
    progress.setValue(0);
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: motion.slide,
      easing: Easing.bezier(...motion.standard),
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (finished) setState((now) => ({ ...now, done: true }));
    });
    return () => run.stop();
  }, [rolling, state.value, progress]);

  return (
    <View>
      <Text {...look} style={styles.tabular} opacity={rolling ? 0 : 1} testID={testID}>
        {value}
      </Text>
      {rolling ? (
        <View aria-hidden testID="rolling-digits" style={styles.digits}>
          {rollingColumns(state.from, value).map((column) => (
            <Column key={column.key} column={column} look={look} progress={progress} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  digits: { position: 'absolute', top: 0, left: 0, flexDirection: 'row' },
  column: { overflow: 'hidden' },
  strip: { position: 'absolute', top: 0, left: 0, right: 0 },
});
