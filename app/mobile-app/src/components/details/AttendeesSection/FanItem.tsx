import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing } from 'react-native';
import { motion } from '@duncit/auth-tokens';

import { useReduceMotion } from '@/hooks/useReduceMotion';

interface Props {
  children: ReactNode;
  /** Where it starts from: back on the first face. */
  from: number;
  /** How far it sits over the face before it. */
  overlap: number;
  /** Hosts sit over their neighbours. */
  raised?: boolean;
}

/** One face fanning out of the stack. mWeb twin: components/motion/avatarFan. */
export function FanItem({ children, from, overlap, raised }: Readonly<Props>) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return undefined;
    }
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: motion.slide,
      easing: Easing.bezier(...motion.spring),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [reduceMotion, progress]);

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });

  return (
    <Animated.View
      style={{
        marginLeft: overlap,
        zIndex: raised ? 1 : 0,
        opacity: progress,
        transform: [{ translateX }],
      }}
    >
      {children}
    </Animated.View>
  );
}
