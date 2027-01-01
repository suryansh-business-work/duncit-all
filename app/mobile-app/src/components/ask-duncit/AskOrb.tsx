import { View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useThemeColors } from '@/hooks/useThemeColors';

const SIZE = 72;

/** The assistant's picture: a lit violet sphere. Decorative. Web twin: AskOrb. */
export function AskOrb() {
  const { onPrimary, primary } = useThemeColors();
  return (
    <View
      testID="ask-duncit-orb"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={SIZE} height={SIZE} viewBox="0 0 72 72">
        <Defs>
          <RadialGradient id="ask-orb" cx="23" cy="20" r="56" gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={onPrimary} />
            <Stop offset={0.4} stopColor={primary} stopOpacity={0.8} />
            <Stop offset={1} stopColor={primary} />
          </RadialGradient>
        </Defs>
        <Circle cx="36" cy="36" r="36" fill="url(#ask-orb)" />
      </Svg>
    </View>
  );
}
