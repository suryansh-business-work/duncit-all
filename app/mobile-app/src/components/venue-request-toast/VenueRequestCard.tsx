import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { dock, motion, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { WaitingVenueRequest } from '@duncit/utils';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useVenueToastStore } from '@/stores/venue-toast.store';

import { Countdown } from './Countdown';
import type { ToastLook } from './look';
import { RequestIcon } from './RequestIcon';
import { VenueRequestList } from './VenueRequestList';

/** How far below its place the card starts. */
const ENTER_FROM = 120;
const BORDER = 2;

interface Props<Row extends WaitingVenueRequest> {
  look: ToastLook<Row>;
  title: string;
  /** The most urgent first: its countdown is the card's. */
  requests: Row[];
  /** A new value replays the icon's hop. */
  replayKey: string;
  onOpen: (request: Row) => void;
}

/**
 * The card itself. There is no way to close it: it goes only once every request
 * is answered. One request opens straight away; several unfold into a list.
 */
export function VenueRequestCard<Row extends WaitingVenueRequest>({
  look,
  title,
  requests,
  replayKey,
  onOpen,
}: Readonly<Props<Row>>) {
  const { testId, tone } = look;
  const { accent } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const setHeight = useVenueToastStore((s) => s.setHeight);
  const [open, setOpen] = useState(false);
  const enter = useRef(new Animated.Value(0)).current;
  const many = requests.length > 1;
  const expanded = many && open;
  // The toast draws this card only when something is waiting.
  const first = requests[0] as Row;
  const venues = [...new Set(requests.map((request) => request.venue_name))].join(', ');

  useEffect(() => {
    const run = Animated.timing(enter, {
      toValue: 1,
      duration: reduceMotion ? 0 : motion.slide,
      easing: Easing.bezier(...motion.spring),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [enter, reduceMotion]);
  useEffect(() => () => setHeight(0, testId), [setHeight, testId]);

  // Only the closed card makes room for itself; the open list lies over the page.
  const measure = (event: LayoutChangeEvent) =>
    setHeight(event.nativeEvent.layout.height + BORDER * 2 + spacing.sm, testId);
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [ENTER_FROM, 0] });

  return (
    <Animated.View style={{ opacity: enter, transform: [{ translateY }] }}>
      <YStack
        testID={testId}
        role="region"
        aria-label={look.region}
        borderRadius={dock.radius}
        borderWidth={BORDER}
        borderColor={`$${tone}`}
        backgroundColor="$surface"
        overflow="hidden"
      >
        {expanded ? (
          <VenueRequestList
            look={look}
            requests={requests}
            onOpen={(request) => {
              setOpen(false);
              onOpen(request);
            }}
          />
        ) : null}
        <XStack
          testID={`${testId}-view`}
          role="button"
          tabIndex={0}
          aria-expanded={many ? expanded : undefined}
          onPress={() => (many ? setOpen((value) => !value) : onOpen(first))}
          onLayout={measure}
          minHeight={64}
          alignItems="center"
          gap={spacing.md}
          padding={spacing.md}
          pressStyle={PRESS_STYLE.row}
        >
          <RequestIcon key={replayKey} tone={tone} icon={look.icon} />
          <YStack flex={1}>
            <XStack alignItems="flex-start" gap={spacing.sm}>
              <Text flex={1} fontSize={14} fontWeight="700" color="$color">
                {title}
              </Text>
              {first.cancels_at === null ? null : <Countdown cancelsAt={first.cancels_at} />}
            </XStack>
            <Text fontSize={13} color="$muted" numberOfLines={1}>
              {many ? venues : `${first.venue_name} · ${first.pod_title}`}
            </Text>
            <Text fontSize={12} color="$muted">
              {look.caption}
            </Text>
            <XStack alignItems="center">
              <Text fontSize={13} fontWeight="700" color="$accent">
                {look.action}
              </Text>
              <MaterialIcons
                name={expanded ? 'expand-less' : 'chevron-right'}
                size={20}
                color={accent}
              />
            </XStack>
          </YStack>
        </XStack>
      </YStack>
    </Animated.View>
  );
}
