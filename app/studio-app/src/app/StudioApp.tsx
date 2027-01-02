import { useCallback, useState } from 'react';
import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { TamaguiProvider } from 'tamagui';

import { AiLimitGate } from '@/components/ai-usage';
import { ChatNewBanner } from '@/components/chat/ChatNewBanner';
import { ClickstreamRoot } from '@/components/clickstream';
import { ColorThemeLayer } from '@/components/ColorThemeLayer';
import { ConsentHost } from '@/components/consent';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ExitConfirmGate } from '@/components/ExitConfirmGate';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SplashOverlay } from '@/components/SplashOverlay';
import { VenueRequestToast } from '@/components/venue-request-toast';
import { navigationRef } from '@/navigation/navigationRef';
import { onRouteChange } from '@/navigation/onRouteChange';
import type { RootStackParamList } from '@/navigation/types';
import { trackCurrentScreen } from '@/services/product-analytics';
import { linkingFor } from '@studio/navigation/linking';
import { StudioRootNavigator } from '@studio/navigation/screens/StudioRootNavigator';
import { currentStudio } from '@studio/variant/currentStudio';

import { useStudioAppBoot } from './useStudioAppBoot';
import { useStudioAppTheme } from './useStudioAppTheme';

/*
  The container is typed by the member app's navigation ref, which its screens,
  push links and chat banner navigate through; the studio app's own routes are
  that same list with this app's tabs under Home.
*/
const containerLinking = linkingFor(
  currentStudio(),
) as unknown as LinkingOptions<RootStackParamList>;

/**
 * A studio app's root: the member app's providers in the member app's order —
 * theme, safe area, error boundary, offline banner, clickstream, navigation —
 * around this app's navigator, plus the member app's global gates (tracking
 * consent, AI limit, Android back-to-exit). Waits for the saved session, so
 * the first screen is the right one, with the boot splash on screen meanwhile.
 */
export function StudioApp() {
  const ready = useStudioAppBoot();
  const { config, mode, navTheme, festive } = useStudioAppTheme();
  const [splashDone, setSplashDone] = useState(false);
  const onSplashDone = useCallback(() => setSplashDone(true), []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TamaguiProvider config={config} defaultTheme={mode}>
        <ColorThemeLayer mode={mode} festive={festive}>
          <SafeAreaProvider initialMetrics={initialWindowMetrics}>
            {/* Nothing mounts until the saved session is read. */}
            {ready ? (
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
                    {/* Not while the splash is up: the one mounted last wins. */}
                    {splashDone ? <StatusBar style={mode === 'dark' ? 'light' : 'dark'} /> : null}
                    <StudioRootNavigator />
                    <ChatNewBanner />
                    {/* Venue Studio: its booking requests. Host Studio: news of its own requests. */}
                    {['venue', 'host'].includes(currentStudio().id) ? (
                      <VenueRequestToast
                        venue={currentStudio().id === 'venue'}
                        host={currentStudio().id === 'host'}
                      />
                    ) : null}
                  </NavigationContainer>
                  <ConsentHost />
                  <AiLimitGate />
                  <ExitConfirmGate />
                </ClickstreamRoot>
              </ErrorBoundary>
            ) : null}
            {/* Over everything from the first frame, so the OS splash hands over. */}
            <SplashOverlay ready={ready} onDone={onSplashDone} />
          </SafeAreaProvider>
        </ColorThemeLayer>
      </TamaguiProvider>
    </GestureHandlerRootView>
  );
}
