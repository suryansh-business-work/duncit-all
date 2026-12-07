import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TamaguiProvider } from 'tamagui';

import { AiLimitGate } from '@/components/ai-usage';
import { ChatNewBanner } from '@/components/chat/ChatNewBanner';
import { ClickstreamRoot } from '@/components/clickstream';
import { ColorThemeLayer } from '@/components/ColorThemeLayer';
import { ConsentHost } from '@/components/consent';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ExitConfirmGate } from '@/components/ExitConfirmGate';
import { OfflineBanner } from '@/components/OfflineBanner';
import { navigationRef } from '@/navigation/navigationRef';
import { onRouteChange } from '@/navigation/onRouteChange';
import type { RootStackParamList } from '@/navigation/types';
import { trackCurrentScreen } from '@/services/product-analytics';
import { linking } from '@venue/navigation/linking';
import { VenueRootNavigator } from '@venue/navigation/screens/VenueRootNavigator';

import { useVenueAppBoot } from './useVenueAppBoot';
import { useVenueAppTheme } from './useVenueAppTheme';

/*
  The container is typed by the member app's navigation ref, which its screens,
  push links and chat banner navigate through; Venue Studio's own routes are
  that same list with this app's tabs under Home.
*/
const containerLinking = linking as unknown as LinkingOptions<RootStackParamList>;

/**
 * Venue Studio's root: the member app's providers in the member app's order —
 * theme, safe area, error boundary, offline banner, clickstream, navigation —
 * around this app's navigator, plus the member app's global gates (tracking
 * consent, AI limit, Android back-to-exit). Waits for the saved session, so
 * the first screen is the right one.
 */
export function VenueApp() {
  const ready = useVenueAppBoot();
  const { config, mode, navTheme } = useVenueAppTheme();
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TamaguiProvider config={config} defaultTheme={mode}>
        <ColorThemeLayer mode={mode}>
          <SafeAreaProvider>
            <ErrorBoundary scope="root">
              <OfflineBanner />
              <ClickstreamRoot>
                <NavigationContainer
                  ref={navigationRef}
                  theme={navTheme}
                  linking={containerLinking}
                  onReady={trackCurrentScreen}
                  onStateChange={onRouteChange}
                >
                  <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
                  <VenueRootNavigator />
                  <ChatNewBanner />
                </NavigationContainer>
                <ConsentHost />
                <AiLimitGate />
                <ExitConfirmGate />
              </ClickstreamRoot>
            </ErrorBoundary>
          </SafeAreaProvider>
        </ColorThemeLayer>
      </TamaguiProvider>
    </GestureHandlerRootView>
  );
}
