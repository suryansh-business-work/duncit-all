import { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { light, spacing } from '@duncit/auth-tokens';
import {
  isScratchDone,
  SCRATCH_COLUMNS,
  SCRATCH_FOIL,
  SCRATCH_ROWS,
  scratchCellAt,
} from '@duncit/utils';
import { Text } from 'tamagui';

const ROWS = Array.from({ length: SCRATCH_ROWS }, (_, row) => row);
const COLUMNS = Array.from({ length: SCRATCH_COLUMNS }, (_, column) => column);
// React Native types `userSelect` on text only; on web the panel needs it too.
const UNSELECTABLE: ViewStyle & Pick<TextStyle, 'userSelect'> = { userSelect: 'none' };

interface Props {
  /** Absent before purchase: the foil is then only a picture of the back. */
  code?: string;
  /** What the untouched foil says. */
  label: string;
  revealed: boolean;
  onReveal: () => void;
}

/** The silver foil over the redeem code — drag across it to take it off. mWeb
 * twin: GiftCardScratch. Screen-reader users have the card's "Reveal code"
 * button instead. */
export function GiftCardScratch({ code, label, revealed, onReveal }: Readonly<Props>) {
  const size = useRef({ width: 0, height: 0 });
  const scratched = useRef(new Set<number>());
  const [count, setCount] = useState(0);
  const live = !!code && !revealed;

  const responder = useMemo(() => {
    const scrape = (event: GestureResponderEvent) => {
      const { locationX, locationY } = event.nativeEvent;
      const { width, height } = size.current;
      const cell = scratchCellAt(locationX, locationY, width, height);
      if (cell === null || scratched.current.has(cell)) return;
      scratched.current.add(cell);
      setCount(scratched.current.size);
      if (isScratchDone(scratched.current.size)) onReveal();
    };
    return PanResponder.create({
      // A sealed foil still takes the touch, so a tap on it never turns the card.
      onStartShouldSetPanResponder: () => true,
      // The page under the card must not scroll away with the scratch.
      onPanResponderTerminationRequest: () => !live,
      onPanResponderGrant: (event) => {
        if (live) scrape(event);
      },
      onPanResponderMove: (event) => {
        if (live) scrape(event);
      },
    });
  }, [live, onReveal]);

  // A plain View, not a Tamagui stack: on web a stack is a bare element that never
  // hears the responder events a drag arrives as.
  return (
    <View
      testID="gift-card-scratch"
      aria-live="polite"
      // Nothing to select until it is shown: on web a drag would select the code and
      // the next stroke would drag that selection instead of scratching.
      style={[styles.panel, revealed ? null : UNSELECTABLE]}
      onLayout={(event) => {
        size.current = event.nativeEvent.layout;
      }}
      {...responder.panHandlers}
    >
      {code ? (
        // Untouchable until it is shown, like the foil above it, so a finger's
        // position is always read against the panel itself.
        <View pointerEvents={revealed ? 'auto' : 'none'}>
          <Text
            testID="gift-card-scratch-code"
            aria-hidden={!revealed}
            accessibilityElementsHidden={!revealed}
            importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
            selectable={revealed}
            color={light.ink}
            fontSize={19}
            fontWeight="700"
            letterSpacing={2}
          >
            {code}
          </Text>
        </View>
      ) : null}
      {revealed ? null : (
        <View testID="gift-card-foil" pointerEvents="none" style={StyleSheet.absoluteFill}>
          {ROWS.map((row) => (
            <View key={row} style={styles.row}>
              {COLUMNS.map((column) => {
                const cell = row * SCRATCH_COLUMNS + column;
                return (
                  <View
                    key={cell}
                    testID={`gift-card-foil-${cell}`}
                    style={[styles.cell, scratched.current.has(cell) && styles.gone]}
                  >
                    {/* This tile's slice of one gradient across the whole panel. */}
                    <LinearGradient
                      colors={SCRATCH_FOIL.colors}
                      locations={SCRATCH_FOIL.stops}
                      start={{ x: -column, y: 0 }}
                      end={{ x: SCRATCH_COLUMNS - column, y: 0 }}
                      style={StyleSheet.absoluteFill}
                    />
                  </View>
                );
              })}
            </View>
          ))}
          {count === 0 ? (
            <View style={[StyleSheet.absoluteFill, styles.centre]}>
              <Text color={SCRATCH_FOIL.ink} fontSize={12.5} fontWeight="700" textAlign="center">
                {label}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    minHeight: 48,
    borderRadius: spacing.md,
    overflow: 'hidden',
    backgroundColor: light.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: { flex: 1, flexDirection: 'row' },
  // A hairline of overlap, so no code shows between two tiles.
  cell: {
    flex: 1,
    marginRight: -StyleSheet.hairlineWidth,
    marginBottom: -StyleSheet.hairlineWidth,
  },
  gone: { opacity: 0 },
  centre: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
});
