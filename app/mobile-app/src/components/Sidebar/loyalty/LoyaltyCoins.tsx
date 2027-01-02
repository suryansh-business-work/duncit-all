import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

const COINS = [
  { x: -14, delay: 0 },
  { x: 12, delay: 260 },
  { x: -2, delay: 520 },
];
const RISE_MS = 1100;

/** Three little coins that leap off the coin face. Decoration only. */
export function LoyaltyCoins({ color }: Readonly<{ color: string }>) {
  const [coins] = useState(() => COINS.map((coin) => ({ ...coin, rise: new Animated.Value(0) })));

  useEffect(() => {
    const run = Animated.parallel(
      coins.map(({ rise, delay }) =>
        Animated.timing(rise, { toValue: 1, duration: RISE_MS, delay, useNativeDriver: true }),
      ),
    );
    run.start();
    return () => run.stop();
  }, [coins]);

  return coins.map(({ rise, x, delay }) => (
    <Animated.View
      key={delay}
      testID="loyalty-coin"
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: color,
        opacity: rise.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
        transform: [
          { translateX: rise.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
          { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -28] }) },
        ],
      }}
    />
  ));
}
