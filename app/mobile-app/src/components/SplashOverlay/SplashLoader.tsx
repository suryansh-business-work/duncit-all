import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from 'tamagui';
import { light, radii, spacing, typography } from '@duncit/auth-tokens';
import { SPLASH_CAPTION_KEYS, SPLASH_STEPS, SPLASH_TIMING, type SplashStep } from '@duncit/utils';

import { Reveal } from '@/animations/Reveal';
import { useTranslation } from '@/hooks/useTranslation';
import { SplashStepIcon } from './SplashStepIcon';

const ICONS: Record<SplashStep, keyof typeof MaterialCommunityIcons.glyphMap> = {
  people: 'account-group-outline',
  plans: 'calendar-month-outline',
  places: 'map-marker-outline',
  party: 'party-popper',
};
const TRACK = 160;
const RUNNER = 56;

/**
 * The live loader at the foot of the boot splash: meet, plan, find and party
 * light up in turn, a runner crosses the track and a line says what is coming.
 * Under reduced motion it is all still. mWeb twin: splash/SplashLoader.
 */
export function SplashLoader({ reduceMotion }: Readonly<{ reduceMotion: boolean }>) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [phase] = useState(() => new Animated.Value(0));
  const [caption, setCaption] = useState(0);

  useEffect(() => {
    if (reduceMotion) {
      phase.setValue(0);
      setCaption(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: SPLASH_STEPS.length,
        duration: SPLASH_STEPS.length * SPLASH_TIMING.step,
        easing: Easing.linear,
        // The web build ignores a native loop's repeat count and would run once.
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    const turn = setInterval(
      () => setCaption((at) => (at + 1) % SPLASH_CAPTION_KEYS.length),
      SPLASH_TIMING.caption,
    );
    return () => {
      loop.stop();
      clearInterval(turn);
    };
  }, [phase, reduceMotion]);

  const runner = phase.interpolate({
    inputRange: [0, SPLASH_STEPS.length],
    outputRange: [-RUNNER, TRACK],
  });

  return (
    <View style={[styles.foot, { paddingBottom: insets.bottom + spacing.xxl }]}>
      <Reveal enter={1} style={styles.block}>
        <View style={styles.row}>
          {SPLASH_STEPS.map((step, index) => (
            <SplashStepIcon
              key={step}
              name={ICONS[step]}
              index={index}
              phase={phase}
              still={reduceMotion}
            />
          ))}
        </View>
        <View style={styles.track}>
          <View style={styles.rail} />
          <Animated.View
            testID="splash-runner"
            style={[styles.runner, { transform: [{ translateX: reduceMotion ? 0 : runner }] }]}
          />
        </View>
        {/* Keyed, so each new line fades and rises in. */}
        <Reveal key={caption} enter={0}>
          <Text
            testID="splash-caption"
            color={light.onPrimary}
            fontSize={typography.size.body}
            fontWeight="600"
            textAlign="center"
          >
            {t(SPLASH_CAPTION_KEYS[caption] as string)}
          </Text>
        </Reveal>
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.screen },
  block: { alignItems: 'center', gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.lg },
  track: { width: TRACK, height: spacing.xs, borderRadius: radii.pill, overflow: 'hidden' },
  rail: { ...StyleSheet.absoluteFill, backgroundColor: light.onPrimary, opacity: 0.3 },
  runner: {
    width: RUNNER,
    height: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: light.onPrimary,
  },
});
