import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

import { UI_MOTION, UI_RADIUS } from '@/components/ui-standard';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PopIn } from './motion';

interface Props {
  /** The step on screen (0-based). */
  step: number;
  /** How far through the current step the host is, 0–1: its segment's fill. */
  fill?: number;
  /** Each step's name, in order. */
  names: readonly string[];
  /** Opens an earlier step; later steps open only through Next, which checks this one. */
  onJump: (target: number) => void;
}

/** One step's bar: filled with the accent as far as it is reached, growing from the left. */
function Bar({ fill, testID }: Readonly<{ fill: number; testID: string }>) {
  const { primary } = useThemeColors();
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(fill)).current;
  useEffect(() => {
    if (reduce) {
      scale.setValue(fill);
      return undefined;
    }
    const run = Animated.timing(scale, {
      toValue: fill,
      duration: UI_MOTION.slow,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [fill, reduce, scale]);
  return (
    <YStack height={5} borderRadius={UI_RADIUS.pill} backgroundColor="$soft" overflow="hidden">
      <Animated.View
        testID={testID}
        style={{
          flex: 1,
          backgroundColor: primary,
          transformOrigin: 'left',
          transform: [{ scaleX: scale }],
        }}
      />
    </YStack>
  );
}

/** The step track: one bar per step with its name under it. Done steps carry a
 * check and are buttons back to themselves; the current one fills with the
 * accent as it opens; later ones wait in the muted ink. A list named "Step n of
 * N" — a progressbar role would hide the back buttons from screen readers.
 * mWeb twin: StepProgress. */
export function StepProgress({ step, fill = 1, names, onJump }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  return (
    <XStack
      testID="create-pod-progress"
      role="list"
      aria-label={t('mweb.createPod.stepCounter', {
        vars: { step: step + 1, total: names.length },
      })}
      gap={6}
    >
      {names.map((name, index) => {
        const done = index < step;
        const current = index === step;
        const reached = current ? fill : 0;
        return (
          <YStack
            key={name}
            testID={`create-pod-progress-step-${index}`}
            role={done ? 'button' : 'listitem'}
            aria-label={done ? t('mweb.createPod.stepGoBack', { vars: { step: name } }) : name}
            accessibilityState={{ selected: current }}
            onPress={done ? () => onJump(index) : undefined}
            pressStyle={done ? PRESS_STYLE.inline : undefined}
            flex={1}
            minWidth={0}
            minHeight={TOUCH_TARGET}
            // Top-aligned, so the bars stay level when one name takes a second line.
            justifyContent="flex-start"
            paddingTop={8}
            gap={4}
          >
            <Bar fill={done ? 1 : reached} testID={`create-pod-progress-fill-${index}`} />
            <XStack alignItems="flex-start" gap={2} minWidth={0}>
              {done ? (
                <PopIn>
                  <MaterialIcons name="check" size={14} color={primary} />
                </PopIn>
              ) : null}
              <Text
                flexShrink={1}
                numberOfLines={2}
                fontSize={12}
                fontWeight={current ? '700' : '600'}
                color={done || current ? '$color' : '$muted'}
              >
                {name}
              </Text>
            </XStack>
          </YStack>
        );
      })}
    </XStack>
  );
}
