import type { ComponentType } from 'react';
import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import type { RootStackParamList } from '@/navigation/types';
import type { StudioOptionsRoute } from '@/utils/studio-mode';

/**
 * Keeps a Studio screen behind its `app_studio_*` flag (studio-catalogue's
 * `appFlag`). On by default — the flag is how ops switches a native screen OFF
 * — so a flag still loading, or never created, keeps the screen. Switched off,
 * the screen is replaced by its Studio options list, where the option is hidden
 * too, so a deep link or a restored stack never lands on a screen ops removed.
 *
 * Applied at MODULE scope in the navigator (S6478), like withProductGate.
 */
export function withStudioFlag<P extends object>(
  Screen: ComponentType<P>,
  flag: string,
  options: StudioOptionsRoute,
): ComponentType<P> {
  function StudioFlagScreen(props: P) {
    const enabled = useFeatureFlag(flag, true);
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    // Every Studio options route is param-less; the narrower signature RN v7 needs.
    const replace: (screen: StudioOptionsRoute) => void = navigation.replace;

    useEffect(() => {
      if (!enabled) replace(options);
    }, [enabled, replace]);

    if (!enabled) return null;
    return <Screen {...props} />;
  }
  StudioFlagScreen.displayName = `withStudioFlag(${Screen.displayName ?? Screen.name})`;
  return StudioFlagScreen;
}
