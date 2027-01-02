import { useCallback, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { askOrbDocument, askOrbStateScript, type AskOrbState } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  state: AskOrbState;
  size: number;
  /** Room for the glow and ripples around the sphere; off for the small mark. */
  halo?: boolean;
  testID: string;
}

/** The shared orb page in a see-through WebView. Decorative. Web twin: OrbFrame. */
export function OrbView({ state, size, halo = true, testID }: Readonly<Props>) {
  const { primary, brand, info } = useThemeColors();
  const web = useRef<WebView>(null);
  const latest = useRef(state);
  latest.current = state;
  // The state it opens in is read once: a later change is a script, not a reload.
  const source = useMemo(
    () => ({
      html: askOrbDocument({ colors: { primary, brand, info }, state: latest.current, halo }),
    }),
    [primary, brand, info, halo],
  );
  const tell = useCallback(() => {
    web.current?.injectJavaScript(askOrbStateScript(latest.current));
  }, []);
  useEffect(tell, [state, tell]);

  return (
    <View
      testID={testID}
      style={{ width: size, height: size, flexShrink: 0 }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <WebView
        ref={web}
        testID={`${testID}-web`}
        originWhitelist={['*']}
        source={source}
        onLoadEnd={tell}
        scrollEnabled={false}
        // Just under 1 so Android composites the WebView safely inside a fading card.
        style={{ flex: 1, backgroundColor: 'transparent', opacity: 0.99 }}
      />
    </View>
  );
}
