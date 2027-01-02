import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useThemeColors } from '@/hooks/useThemeColors';

/** One corner's glow: where it sits (as a share of the screen), how far it reaches and how strong. */
const GLOWS = [
  { id: 'ask-glow-top', cx: '100%', cy: '0%', rx: '100%', ry: '36%', opacity: 0.3 },
  { id: 'ask-glow-bottom', cx: '0%', cy: '100%', rx: '92%', ry: '50%', opacity: 0.18 },
] as const;

/** The ground Ask Duncit sits on: the brand colour glowing in from two corners. Web twin: askGroundSx. */
export function AskGround() {
  const { primary } = useThemeColors();
  return (
    <Svg
      testID="ask-duncit-ground"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Defs>
        {GLOWS.map((glow) => (
          <RadialGradient
            key={glow.id}
            id={glow.id}
            cx={glow.cx}
            cy={glow.cy}
            rx={glow.rx}
            ry={glow.ry}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset={0} stopColor={primary} stopOpacity={glow.opacity} />
            <Stop offset={1} stopColor={primary} stopOpacity={0} />
          </RadialGradient>
        ))}
      </Defs>
      {GLOWS.map((glow) => (
        <Rect key={glow.id} x="0" y="0" width="100%" height="100%" fill={`url(#${glow.id})`} />
      ))}
    </Svg>
  );
}
