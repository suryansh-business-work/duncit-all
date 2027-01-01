import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { LoyaltyTeaserFace } from '@duncit/utils';

import type { IconName } from '../profileSections';
import { LoyaltyCoins } from './LoyaltyCoins';
import { useFaceColors } from './useFaceColors';

const FACE_ICONS: Record<LoyaltyTeaserFace, IconName> = {
  coins: 'monetization-on',
  friend: 'group',
  gift: 'card-giftcard',
};
const FLIP_MS = 440;

/** The Loyalty card's tile: it flips over to each new face with a small pop. */
export function LoyaltyArt({
  face,
  moving,
}: Readonly<{ face: LoyaltyTeaserFace; moving: boolean }>) {
  const { ink, tint } = useFaceColors(face);
  const [flip] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!moving) {
      flip.setValue(1);
      return undefined;
    }
    flip.setValue(0);
    const run = Animated.timing(flip, { toValue: 1, duration: FLIP_MS, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [face, moving, flip]);

  const transform = [
    { perspective: 400 },
    { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '0deg'] }) },
    { scale: flip.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1.14, 1] }) },
  ];

  return (
    <Animated.View
      testID={`loyalty-art-${face}`}
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tint,
        transform,
      }}
    >
      <MaterialIcons name={FACE_ICONS[face]} size={22} color={ink} />
      {moving && face === 'coins' ? <LoyaltyCoins color={ink} /> : null}
    </Animated.View>
  );
}
