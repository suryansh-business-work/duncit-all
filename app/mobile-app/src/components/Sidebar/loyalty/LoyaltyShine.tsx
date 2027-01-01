import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { LoyaltyTeaserFace } from '@duncit/utils';

import { useFaceColors } from './useFaceColors';

const SWEEP_MS = 1400;
const REST_MS = 1000;

/** A light sweep across the header and a border that breathes in the face's colour. */
export function LoyaltyShine({ face }: Readonly<{ face: LoyaltyTeaserFace }>) {
  const { ink, tint } = useFaceColors(face);
  const [sweep] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const run = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, useNativeDriver: true }),
        Animated.delay(REST_MS),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    run.start();
    return () => run.stop();
  }, [sweep]);

  return (
    <>
      <Animated.View
        testID="loyalty-sweep"
        pointerEvents="none"
        style={[
          styles.sweep,
          {
            transform: [
              { translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-90, 380] }) },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={['transparent', tint, 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        testID="loyalty-glow"
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.glow,
          {
            borderColor: ink,
            opacity: sweep.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.2, 0.8, 0.2] }),
          },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  sweep: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 90 },
  glow: { borderWidth: 1.5, borderRadius: 24 },
});
