import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { useAuthHeroMedia } from '@/components/AuthBackground/useAuthHeroMedia';
import { AuthWordmark } from '@/components/AuthWordmark';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useLoadingRegion } from '@/components/Skeleton/useLoadingRegion';
import { useReduceMotion } from '@/hooks/useReduceMotion';

const PULSE_MS = 800;
const PULSE_LOW = 0.45;
const WORDMARK_SIZE = 44;
const BACKDROP_BLUR = 24;
const BACKDROP_OPACITY = 0.35;

/**
 * What the app shows while the saved session is read, so a cold start is never a
 * blank screen: the wordmark breathing over the login picture, and the shape of
 * the sheet that is coming.
 */
export function BootScreen() {
  const { imageUrl } = useAuthHeroMedia();
  const reduceMotion = useReduceMotion();
  const region = useLoadingRegion();
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(1);
      return undefined;
    }
    const to = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: PULSE_MS,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([to(PULSE_LOW), to(1)]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <YStack flex={1} backgroundColor="$background" testID="boot-screen" {...region}>
      {imageUrl ? (
        <YStack style={StyleSheet.absoluteFill} opacity={BACKDROP_OPACITY} pointerEvents="none">
          <AppImage
            testID="boot-backdrop"
            source={{ uri: imageUrl }}
            style={StyleSheet.absoluteFill}
            blurRadius={BACKDROP_BLUR}
          />
        </YStack>
      ) : null}
      <YStack flex={1} alignItems="center" justifyContent="center">
        <Animated.View style={{ opacity: pulse }}>
          <AuthWordmark size={WORDMARK_SIZE} />
        </Animated.View>
      </YStack>
      <YStack
        padding={20}
        gap={12}
        backgroundColor="$surface"
        borderTopLeftRadius={radii.xl}
        borderTopRightRadius={radii.xl}
      >
        <Skeleton height={52} radius={radii.lg} />
        <Skeleton height={52} radius={radii.pill} />
        <Skeleton width="60%" height={16} style={{ alignSelf: 'center' }} />
      </YStack>
    </YStack>
  );
}
