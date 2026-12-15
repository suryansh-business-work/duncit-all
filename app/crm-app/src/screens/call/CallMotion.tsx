import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack, useTheme } from 'tamagui';
import { tokens } from '@duncit/theme/tokens';
import type { CrmCallMotion } from '@duncit/utils';

import { MOBILE } from '@/constants/design';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** One ring of the ripple, from the badge outwards. */
const RING_MS = tokens.motion.slow * 6;
const BADGE = MOBILE.touch * 1.5;

const ICONS: Record<CrmCallMotion, keyof typeof MaterialIcons.glyphMap> = {
  ringing: 'ring-volume',
  talking: 'phone-in-talk',
  still: 'call',
};

/**
 * The call badge (the portal's call stage avatar): a ripple spreads from it
 * while a phone rings, and it turns solid with the talking icon once both
 * people are on the line.
 * With the phone's "reduce motion" on, it stays still.
 */
export function CallMotion({ motion }: Readonly<{ motion: CrmCallMotion }>) {
  const theme = useTheme();
  const reduce = useReduceMotion('crm-app/CallMotion');
  const ring = useRef(new Animated.Value(0)).current;
  const rippling = motion === 'ringing' && !reduce;

  useEffect(() => {
    if (!rippling) return undefined;
    ring.setValue(0);
    const loop = Animated.loop(
      Animated.timing(ring, {
        toValue: 1,
        duration: RING_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [rippling, ring]);

  const active = motion !== 'still';
  return (
    <YStack
      width={BADGE * 2}
      height={BADGE * 2}
      alignItems="center"
      justifyContent="center"
      aria-hidden
      testID="call-motion"
    >
      {rippling ? (
        <Animated.View
          testID="call-motion-ripple"
          style={{
            position: 'absolute',
            width: BADGE,
            height: BADGE,
            borderRadius: BADGE / 2,
            backgroundColor: theme.primary?.val,
            opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }],
          }}
        />
      ) : null}
      <YStack
        width={BADGE}
        height={BADGE}
        borderRadius={BADGE / 2}
        alignItems="center"
        justifyContent="center"
        backgroundColor={active ? '$primary' : '$soft'}
      >
        <MaterialIcons
          name={ICONS[motion]}
          size={MOBILE.icon * 1.5}
          color={active ? theme.onPrimary?.val : theme.muted?.val}
        />
      </YStack>
    </YStack>
  );
}
