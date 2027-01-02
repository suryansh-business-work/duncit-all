import { useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Text } from 'tamagui';
import { motion, spacing } from '@duncit/auth-tokens';
import { ROW_SWIPE_ACTION_WIDTH as WIDTH, rowSwipeOffset, rowSwipeSettle } from '@duncit/utils';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  children: ReactNode;
  /** The same handler the row's own delete button calls, confirm step and all. */
  onDelete: () => void;
  testID: string;
}

/**
 * A swipe to the left that uncovers Delete. The swipe deletes nothing by itself:
 * pressing Delete is the confirm step. The row keeps its own delete button, which
 * is the screen-reader path, so this copy is hidden from it. mWeb twin:
 * components/motion/SwipeToDelete.
 */
export function SwipeToDelete({ children, onDelete, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const { danger, onDanger } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const x = useRef(new Animated.Value(0)).current;
  const resting = useRef(0);
  const dragged = useRef(0);
  const [used, setUsed] = useState(false);

  const rest = (to: number) => {
    resting.current = to;
    if (reduceMotion) {
      x.setValue(to);
      return;
    }
    Animated.timing(x, {
      toValue: to,
      duration: motion.fast,
      easing: Easing.bezier(...motion.standard),
      useNativeDriver: true,
    }).start();
  };

  // Claims only clearly sideways drags, so the list still scrolls.
  const pan = Gesture.Pan()
    .runOnJS(true)
    .withTestId(testID)
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onStart(() => {
      dragged.current = resting.current;
      setUsed(true);
    })
    .onUpdate((event) => {
      dragged.current = rowSwipeOffset(resting.current, event.translationX);
      x.setValue(dragged.current);
    })
    .onEnd((_event, success) => {
      rest(success ? rowSwipeSettle(dragged.current) : resting.current);
    });

  // The action rides the row's right edge in from outside.
  const actionX = x.interpolate({ inputRange: [-WIDTH, 0], outputRange: [0, WIDTH] });

  return (
    <View testID={testID} style={used ? styles.clip : undefined}>
      <GestureDetector gesture={pan}>
        <Animated.View collapsable={false} style={{ transform: [{ translateX: x }] }}>
          {children}
        </Animated.View>
      </GestureDetector>
      {used ? (
        <Animated.View
          aria-hidden
          style={[styles.action, { backgroundColor: danger, transform: [{ translateX: actionX }] }]}
        >
          <Pressable
            testID={`${testID}-delete`}
            accessibilityRole="button"
            onPress={() => {
              rest(0);
              onDelete();
            }}
            style={styles.press}
          >
            <MaterialIcons name="delete-outline" size={20} color={onDanger} />
            <Text fontSize={12} fontWeight="700" color={onDanger}>
              {t('mweb.common.delete')}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  action: { position: 'absolute', top: 0, bottom: 0, right: 0, width: WIDTH },
  press: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
