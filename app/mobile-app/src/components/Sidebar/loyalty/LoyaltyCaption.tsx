import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { Text } from 'tamagui';
import { splitAround } from '@duncit/utils';

import { useFaceColors } from './useFaceColors';
import type { LoyaltyTeaserLine } from './useLoyaltyTeaser';

const SLIDE_MS = 450;

/** The teaser line, sliding up into place, its number in the face's colour. */
export function LoyaltyCaption({
  line,
  moving,
}: Readonly<{ line: LoyaltyTeaserLine; moving: boolean }>) {
  const { ink } = useFaceColors(line.face);
  const [rise] = useState(() => new Animated.Value(1));
  const [before, part, after] = splitAround(line.text, line.highlight);

  useEffect(() => {
    if (!moving) {
      rise.setValue(1);
      return undefined;
    }
    rise.setValue(0);
    const run = Animated.timing(rise, { toValue: 1, duration: SLIDE_MS, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [line.text, moving, rise]);

  return (
    <Animated.View
      style={{
        opacity: rise,
        transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      <Text testID="loyalty-caption" numberOfLines={1} fontSize={12} color="$muted">
        {before}
        <Text fontSize={12} fontWeight="700" color={ink}>
          {part}
        </Text>
        {after}
      </Text>
    </Animated.View>
  );
}
