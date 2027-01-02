import { Animated, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { light, radii, spacing } from '@duncit/auth-tokens';

const DISC = 48;
const GLYPH = 26;
const HALO_REST = 0.14;
const HALO_LIT = 0.32;

interface SplashStepIconProps {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  /** Its turn in the wave. */
  index: number;
  /** Runs from 0 to the number of icons, over and over. */
  phase: Animated.Value;
  still: boolean;
}

/** One of the loader's icons: it lifts and brightens when the wave reaches it. */
export function SplashStepIcon({ name, index, phase, still }: Readonly<SplashStepIconProps>) {
  const turn = [index, index + 0.5, index + 1];
  const at = (rest: number, lit: number) =>
    still
      ? rest
      : phase.interpolate({
          inputRange: turn,
          outputRange: [rest, lit, rest],
          extrapolate: 'clamp',
        });

  return (
    <Animated.View
      testID="splash-step"
      style={[
        styles.disc,
        { transform: [{ translateY: at(0, -spacing.sm) }, { scale: at(1, 1.12) }] },
      ]}
    >
      <Animated.View style={[styles.halo, { opacity: at(HALO_REST, HALO_LIT) }]} />
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <MaterialCommunityIcons name={name} size={GLYPH} color={light.onPrimary} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disc: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center' },
  halo: { ...StyleSheet.absoluteFill, borderRadius: radii.pill, backgroundColor: light.onPrimary },
});
