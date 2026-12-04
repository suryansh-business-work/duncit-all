import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { YStack } from 'tamagui';
import { withAlpha } from '@duncit/buttons-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';

/** The breathing disc behind the rings, and the ring diameters, outermost first. */
const OUTER = 168;
const RINGS = [OUTER, 120, 76];
const PIN = 40;
const PULSE_MS = 2400;

/**
 * The Discover card's art: Admin › Branding's map picture when one is set,
 * then, from theme colours only, rings in the accent around a pin (it reads as
 * "you are here" on the map), the outer one breathing slowly so the card reads
 * as live. Still when the device asks for less motion.
 */
export function NearbyRadarArt({ map }: Readonly<{ map?: string }>) {
  const { primary, onPrimary } = useThemeColors();
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: PULSE_MS,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduce]);

  const outer = OUTER;
  return (
    <YStack testID="nearby-radar-art" flex={1} alignItems="center" justifyContent="center">
      {map ? (
        <Image
          testID="nearby-radar-map"
          source={{ uri: map }}
          contentFit="cover"
          accessible={false}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
      <Animated.View
        testID="nearby-radar-pulse"
        style={{
          position: 'absolute',
          width: outer,
          height: outer,
          borderRadius: outer / 2,
          backgroundColor: withAlpha(primary, 0.12),
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0.35] }),
          transform: [
            { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.05] }) },
          ],
        }}
      />
      {RINGS.map((size, index) => (
        <YStack
          key={size}
          position="absolute"
          width={size}
          height={size}
          borderRadius={size / 2}
          borderWidth={1.5}
          borderColor={withAlpha(primary, 0.25 + index * 0.15)}
        />
      ))}
      <YStack
        width={PIN}
        height={PIN}
        borderRadius={PIN / 2}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$primary"
      >
        <MaterialIcons name="place" size={24} color={onPrimary} />
      </YStack>
    </YStack>
  );
}
