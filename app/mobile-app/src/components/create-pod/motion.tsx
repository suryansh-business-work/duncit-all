import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing } from 'react-native';

import { UI_MOTION } from '@/components/ui-standard';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/**
 * Create Pod's motion, in one place. Entry animations were taken out app-wide
 * for performance (animations/Reveal), so these few are deliberately cheap:
 * transform + opacity on the native driver, one short run, nothing looping.
 * Each is skipped for anyone who asked the device for less motion.
 * mWeb twin: pages/create-pod-page/create-pod/motion.ts.
 */

/** How far a step slides in from the side it comes from. */
const STEP_SHIFT = 24;
/** A blocked Next nudges its notice this far, once each way. */
const NUDGE_SHIFT = 6;

const timing = (value: Animated.Value, toValue: number, duration: number) =>
  Animated.timing(value, {
    toValue,
    duration,
    easing: Easing.out(Easing.cubic),
    useNativeDriver: true,
  });

/** A check mark or badge arriving: grows from nothing with a slight overshoot. */
export function PopIn({ children, testID }: Readonly<{ children: ReactNode; testID?: string }>) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      scale.setValue(1);
      return undefined;
    }
    const run = Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [reduce, scale]);
  return (
    <Animated.View testID={testID} style={{ transform: [{ scale }] }}>
      {children}
    </Animated.View>
  );
}

interface StepTransitionProps {
  /** The step on screen; a new value plays the slide. */
  step: number;
  children: ReactNode;
}

/** The step's content sliding in from the side the host is heading: from the
 * right going forward, from the left going back. */
export function StepTransition({ step, children }: Readonly<StepTransitionProps>) {
  const reduce = useReduceMotion();
  const previous = useRef(step);
  const shift = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (previous.current === step) return undefined;
    const forward = step > previous.current;
    previous.current = step;
    if (reduce) return undefined;
    shift.setValue(forward ? STEP_SHIFT : -STEP_SHIFT);
    opacity.setValue(0);
    const run = Animated.parallel([
      timing(shift, 0, UI_MOTION.slow),
      timing(opacity, 1, UI_MOTION.slow),
    ]);
    run.start();
    return () => {
      run.stop();
      shift.setValue(0);
      opacity.setValue(1);
    };
  }, [step, reduce, shift, opacity]);
  return (
    <Animated.View
      testID="create-pod-step-transition"
      style={{ opacity, transform: [{ translateX: shift }] }}
    >
      {children}
    </Animated.View>
  );
}

/** A notice that nudges sideways once each time `signal` changes — a blocked
 * Next pressed again — so the eye finds it. */
export function Nudge({ signal, children }: Readonly<{ signal: number; children: ReactNode }>) {
  const reduce = useReduceMotion();
  const shift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce || signal === 0) return undefined;
    const step = UI_MOTION.fast / 2;
    const run = Animated.sequence([
      timing(shift, -NUDGE_SHIFT, step),
      timing(shift, NUDGE_SHIFT, UI_MOTION.fast),
      timing(shift, 0, step),
    ]);
    run.start();
    return () => {
      run.stop();
      shift.setValue(0);
    };
  }, [signal, reduce, shift]);
  return <Animated.View style={{ transform: [{ translateX: shift }] }}>{children}</Animated.View>;
}
