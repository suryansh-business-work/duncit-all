import { useMemo, useRef, useState } from 'react';
import {
  Animated,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { XStack, YStack } from 'tamagui';
import { dock, radii, spacing } from '@duncit/auth-tokens';

import { DepthItem } from '@/components/ScrollRail/DepthItem';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { LiveRole, LiveRoleGroup } from '@/utils/live-roles';

import { LiveRoleCard } from './LiveRoleCard';

/** A card never grows wider than a phone's, on a tablet or a fold opened out. */
const MAX_CARD = 480;
/** How much of the next card shows past the one being read. */
const PEEK = spacing.xxl;
const DOT = 6;

interface Props {
  groups: LiveRoleGroup[];
  compact: boolean;
  onOpen: (role: LiveRole) => void;
}

function Dots({ count, active }: Readonly<{ count: number; active: number }>) {
  return (
    <XStack
      testID="live-dots"
      alignSelf="center"
      gap={spacing.xs}
      padding={spacing.xs}
      borderRadius={radii.pill}
      backgroundColor="$surface"
      aria-hidden
    >
      {Array.from({ length: count }, (_, index) => (
        <YStack
          key={index}
          testID={index === active ? 'live-dot-active' : 'live-dot'}
          width={DOT}
          height={DOT}
          borderRadius={radii.pill}
          backgroundColor={index === active ? '$primary' : '$inputBorder'}
        />
      ))}
    </XStack>
  );
}

/**
 * The live strip: one card fills the row; two or more swipe and snap, with the
 * next one peeking in and a dot for each.
 */
export function LiveRoleCarousel({ groups, compact, onOpen }: Readonly<Props>) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const scrollX = useRef(new Animated.Value(0)).current;
  const [active, setActive] = useState(0);
  const single = groups.length === 1;
  const cardWidth = Math.min(width - dock.inset * 2 - (single ? 0 : PEEK), MAX_CARD);
  const interval = cardWidth + spacing.cardGap;

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
        listener: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
          setActive(Math.max(0, Math.round(event.nativeEvent.contentOffset.x / interval))),
      }),
    [interval, scrollX],
  );

  if (single) {
    return (
      <YStack alignSelf="center" width={cardWidth}>
        <LiveRoleCard
          group={groups[0]!}
          compact={compact}
          onPress={() => onOpen(groups[0]!.role)}
        />
      </YStack>
    );
  }

  return (
    <YStack gap={spacing.xs}>
      <Animated.ScrollView
        testID="live-carousel"
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={interval}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentContainerStyle={{
          gap: spacing.cardGap,
          paddingLeft: dock.inset,
          // Enough room after the last card for it to snap to the reading place.
          paddingRight: width - dock.inset - cardWidth,
          paddingVertical: spacing.xs,
        }}
      >
        {groups.map((group) => {
          const card = (
            <YStack key={group.role} width={cardWidth} flexGrow={1}>
              <LiveRoleCard group={group} compact={compact} onPress={() => onOpen(group.role)} />
            </YStack>
          );
          // The depth wrapper reads its own place in the row, so it is the
          // row's direct child: inside a width box every card would read as first.
          return reduceMotion ? (
            card
          ) : (
            <DepthItem
              key={group.role}
              testID={`live-depth-${group.role}`}
              scrollX={scrollX}
              inset={dock.inset}
            >
              {card}
            </DepthItem>
          );
        })}
      </Animated.ScrollView>
      {compact ? null : <Dots count={groups.length} active={Math.min(active, groups.length - 1)} />}
    </YStack>
  );
}
