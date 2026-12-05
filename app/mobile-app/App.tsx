import { useCallback, useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TamaguiProvider } from 'tamagui';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ColorThemeLayer } from '@/components/ColorThemeLayer';
import { ClickstreamRoot } from '@/components/clickstream';
import { useBranding } from '@/hooks/useBranding';
import { useBrandFont } from '@/hooks/useBrandFont';
import { setWebFavicon } from '@/services/web-favicon';
import { cachedDuid, logClientInfo } from '@/services/device';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ChatNewBanner } from '@/components/chat/ChatNewBanner';
import { RootNavigator } from '@/navigation/RootNavigator';
import { NativeTourProvider } from '@/tours/NativeTourProvider';
import { SplashOverlay } from '@/components/SplashOverlay';
import { ForceUpdateGate } from '@/components/ForceUpdateGate';
import { AppPopup } from '@/components/AppPopup';
import { OccasionLayer } from '@/components/occasion';
import { AiLimitGate } from '@/components/ai-usage';
import { ConsentHost } from '@/components/consent';
import { ExitConfirmGate } from '@/components/ExitConfirmGate';
import { linking } from '@/navigation/linking';
import { initShortLinkAttribution } from '@/services/short-link-attribution';
import { startProductAnalytics, trackCurrentScreen } from '@/services/product-analytics';
import { onRouteChange } from '@/navigation/onRouteChange';
import { navigationRef } from '@/navigation/navigationRef';
import { useUserInfoSession } from '@/hooks/useUserInfoSession';
import { useOccasionAppearance } from '@/hooks/useOccasionAppearance';
import { useAppearancePalettes } from '@/hooks/useAppearancePalettes';
import { useAppBranding } from '@/hooks/useBrandingAppearance';
import { loadWebFonts } from '@/services/web-fonts';
import { useAuthStore } from '@/stores/auth.store';
import { useAppVersionStore } from '@/stores/app-version.store';
import { useConfigStore } from '@/stores/config.store';
import { useThemeStore } from '@/stores/theme.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { useCartStore } from '@/stores/cart.store';
import { useConsentStore } from '@/stores/consent.store';
import { LOCAL_PALETTES } from './tamagui.config';
import { useBrandTamaguiConfig } from '@/hooks/useBrandTamaguiConfig';
import { configureLogs, httpTransport, detectEnvironment } from '@duncit/logs';
import { config as appConfig } from '@/constants/config';

// Inject the brand web font (Quicksand) on web; no-op on native. Runs once at
// module load so the stylesheet is requested before first paint.
loadWebFonts();

// Ship structured, file-level logs to SignOz (via the server /logs ingest).
// Native has no `location`, so environment/url are derived from the API base URL
// (localhost / staging.*.duncit.com / *.duncit.com) the app is pointed at.
// `os` splits native logs into iOS / Android / native-web for the telemetry Bugs view.
const DEVICE_OS = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
configureLogs(
  // The token and device id ride along as headers, exactly as on a GraphQL
  // call, so the server can attribute the log to the signed-in account. Both
  // are read from memory rather than the Keychain: building headers cannot
  // await, and a log written before the first read simply goes without them.
  httpTransport(`${appConfig.apiUrl}/logs`, {
    getToken: () => useAuthStore.getState().token,
    getDeviceId: cachedDuid,
  }),
  {
    platform: 'native',
    os: DEVICE_OS,
    environment: detectEnvironment(appConfig.apiUrl),
    url: () => appConfig.apiUrl,
    host: () => {
      try {
        return new URL(appConfig.apiUrl).host;
      } catch {
        return undefined;
      }
    },
    client: logClientInfo,
  },
);

/**
 * App root: Tamagui theming + SafeArea + React Navigation. The theme store and
 * auth store are hydrated on launch; rendering waits until the persisted token
 * has been read so the navigation gate starts on the correct group.
 */
export default function App() {
  const scheme = useThemeStore((s) => s.scheme);
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const hydrateStudioMode = useStudioModeStore((s) => s.hydrate);
  const hydrateCart = useCartStore((s) => s.hydrate);
  const hydrateConsent = useConsentStore((s) => s.hydrate);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const ready = useAuthStore((s) => s.ready);
  const loadConfig = useConfigStore((s) => s.load);
  const loadAppVersion = useAppVersionStore((s) => s.fetch);
  // The account, its coin balance and the drawer policies: one request per session.
  useUserInfoSession();
  const { data: brandingData } = useBranding();
  // Admin-picked Google Font (Branding → Fonts → Mobile App): once loaded, the
  // Tamagui config is rebuilt around it so every Text/heading re-themes.
  const brandFont = useBrandFont();
  // Sidebar → Appearance's colour theme, then Branding → Theme tokens over it
  // (the bundled palettes, same reference, until either changes anything).
  const branding = useAppBranding(brandingData?.branding);
  const brandPalettes = useAppearancePalettes(LOCAL_PALETTES, branding);
  // Marketing → Occasions: the live festive look's colours over those (same
  // reference without a look) and the mode it may pin (Halloween is a night).
  const { look, palettes, mode, navTheme } = useOccasionAppearance(brandPalettes, scheme);
  const tamaguiConfig = useBrandTamaguiConfig(brandFont, palettes, branding);
  // The look's greeting waits for the boot splash to lift, so nobody misses it.
  const [splashDone, setSplashDone] = useState(false);
  const onSplashDone = useCallback(() => setSplashDone(true), []);

  // Web build: swap the favicon to the admin-configured one once branding loads.
  useEffect(() => {
    setWebFavicon(brandingData?.branding?.mobile_favicon_url ?? '');
  }, [brandingData]);

  useEffect(() => {
    hydrateTheme();
    hydrateStudioMode();
    hydrateCart().catch(() => undefined);
    // The tracking choice: until it is read, nothing optional runs and the
    // consent sheet stays closed.
    hydrateConsent().catch(() => undefined);
    bootstrap();
    // Pull Google/Maps config from the server (Tech portal source); best-effort,
    // the env fallback applies until it resolves.
    loadConfig();
    // Fetch the latest published app version for the force-update gate (public,
    // best-effort — a failure leaves the gate open, never locking users out).
    loadAppVersion();
  }, [
    hydrateTheme,
    hydrateStudioMode,
    hydrateCart,
    hydrateConsent,
    bootstrap,
    loadConfig,
    loadAppVersion,
  ]);

  // Short-link attribution: the URL the app was opened with (a duncit.com short link's
  // App Link carries dl/dlc markers) and every URL received while running; unsubscribed on teardown.
  useEffect(() => initShortLinkAttribution(), []);
  // Product analytics + clickstream: app_open, lifecycle, screens, touches (ClickstreamRoot).
  useEffect(() => startProductAnalytics(), []);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TamaguiProvider config={tamaguiConfig} defaultTheme={mode}>
        <ColorThemeLayer mode={mode}>
          <SafeAreaProvider>
            <ErrorBoundary scope="root">
              <OfflineBanner />
              <ClickstreamRoot>
                <NavigationContainer
                  ref={navigationRef}
                  theme={navTheme}
                  linking={linking}
                  onReady={trackCurrentScreen}
                  onStateChange={onRouteChange}
                >
                  <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
                  {/* Inside NavigationContainer so a tour survives the
                      navigation that takes the user to its screen. */}
                  <NativeTourProvider>
                    <RootNavigator />
                  </NativeTourProvider>
                  {/* Over every screen: a message in a room that is not open. */}
                  <ChatNewBanner />
                </NavigationContainer>
                {/* The festive look over every screen, under the splash and
                    gates; touches pass through all but its own buttons. */}
                <OccasionLayer look={look} greet={splashDone} />
                <SplashOverlay onDone={onSplashDone} />
                {/* Below the update gate on purpose: a blocked build must see
                    the store prompt, not a campaign image over it. */}
                <AppPopup />
                {/* The first-launch tracking question, and the signed-in sync
                    that records the answer on the server. */}
                <ConsentHost />
                {/* "AI usage limit reached", raised by any AI call on any screen. */}
                <AiLimitGate />
                <ForceUpdateGate />
                {/* Global, like the two above: the back button is pressed from
                    every screen, so the guard cannot live inside one. */}
                <ExitConfirmGate />
              </ClickstreamRoot>
            </ErrorBoundary>
          </SafeAreaProvider>
        </ColorThemeLayer>
      </TamaguiProvider>
    </GestureHandlerRootView>
  );
}
