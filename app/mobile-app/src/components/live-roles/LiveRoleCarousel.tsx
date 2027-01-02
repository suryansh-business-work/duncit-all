import { useState } from 'react';
import {
  ScrollView,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import type { LiveRole, LiveRoleGroup } from '@/utils/live-roles';

import { LiveRoleCard } from './LiveRoleCard';

/** A card never grows wider than a phone's, on a tablet or a fold opened out. */
const MAX_CARD = 480;
/** From the screen's edge to the card being read; the neighbours peek into it. */
const SIDE = spacing.xl;
const GAP = spacing.sm;
const DOT = 6;
const ACTIVE_DOT = DOT * 3;

interface Props {
  groups: LiveRoleGroup[];
  compact: boolean;
  onOpen: (role: LiveRole) => void;
}

function Dots({ count, active }: Readonly<{ count: number; active: number }>) {
  return (
    <XStack testID="live-dots" alignSelf="center" gap={spacing.xs} aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <YStack
          key={index}
          testID={index === active ? 'live-dot-active' : 'live-dot'}
          width={index === active ? ACTIVE_DOT : DOT}
          height={DOT}
          borderRadius={radii.pill}
          backgroundColor={index === active ? '$primary' : '$borderColor'}
        />
      ))}
    </XStack>
  );
}

/**
 * The live strip: one card sits in the middle; two or more swipe and snap, with
 * the neighbours peeking in and a dot for each.
 */
export function LiveRoleCarousel({ groups, compact, onOpen }: Readonly<Props>) {
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(0);
  const cardWidth = Math.min(width - SIDE * 2, MAX_CARD);
  const interval = cardWidth + GAP;

  if (groups.length === 1) {
    return (
      <YStack alignSelf="center" width={cardWidth} paddingBottom={compact ? 0 : spacing.md}>
        <LiveRoleCard
          group={groups[0]!}
          compact={compact}
          onPress={() => onOpen(groups[0]!.role)}
        />
      </YStack>
    );
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setActive(Math.max(0, Math.round(event.nativeEvent.contentOffset.x / interval)));

  return (
    <YStack>
      <ScrollView
        testID="live-carousel"
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={interval}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentContainerStyle={{
          gap: GAP,
          paddingLeft: SIDE,
          // Enough room after the last card for it to snap to the reading place.
          paddingRight: width - SIDE - cardWidth,
          paddingTop: spacing.md,
          paddingBottom: spacing.sm,
        }}
      >
        {groups.map((group) => (
          <YStack key={group.role} width={cardWidth}>
            <LiveRoleCard group={group} compact={compact} onPress={() => onOpen(group.role)} />
          </YStack>
        ))}
      </ScrollView>
      {compact ? null : <Dots count={groups.length} active={Math.min(active, groups.length - 1)} />}
    </YStack>
  );
}
