import { useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { TamaguiProvider, Theme } from 'tamagui';
import { configureLogs, detectEnvironment, fireAndForget, httpTransport, logs } from '@duncit/logs';

import config from './tamagui.config';
import { config as appConfig } from '@/constants/config';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ClickstreamRoot } from '@/components/clickstream';
import { LaunchSplashGate } from '@/components/LaunchSplash';
import { AppNavigation } from '@/navigation/AppNavigation';
import { startProductAnalytics } from '@/services/product-analytics';
import { peekToken } from '@/services/session';
import { useAppSession } from '@/hooks/useAppSession';
import { resolveColorMode, resolveCrmTheme, useAppearanceStore } from '@/stores/appearance.store';
import { useWorkspaceStore } from '@/stores/workspace.store';

// Structured logs to the server's /logs ingest (SignOz), attributed to the
// signed-in account the same way a GraphQL call is.
// A demo workspace's session means nothing to Duncit's own server, so it is not sent there.
const logToken = () => (useWorkspaceStore.getState().demo ? null : peekToken());
configureLogs(httpTransport(`${appConfig.apiUrl}/logs`, { getToken: logToken }), {
  platform: 'native',
  os: Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : 'web',
  environment: detectEnvironment(appConfig.apiUrl),
  url: () => appConfig.apiUrl,
});

// The native splash stays up until the launch video draws its first frame (LaunchSplash).
fireAndForget(SplashScreen.preventAutoHideAsync(), logs.crmApp, 'crm-app/App', 'splash');

/**
 * Duncit CRM: the CRM portal on an Android phone, plus a dialer, caller ID and
 * call logging. Root error boundary → theme → navigation; the session hook
 * restores sign-in and starts the call sync.
 */
export default function App() {
  const system = useColorScheme();
  const saved = useAppearanceStore((s) => s.mode);
  const scheme = resolveColorMode(saved, system);
  const themeId = resolveCrmTheme(useAppearanceStore((s) => s.colorTheme));
  // Once per cold start: the app loads under the launch video.
  const [launching, setLaunching] = useState(true);
  useAppSession();
  useEffect(() => {
    fireAndForget(
      useAppearanceStore.getState().hydrate(),
      logs.crmApp,
      'crm-app/App',
      'appearance',
    );
  }, []);
  // Usage analytics: lifecycle, screens and touches (ClickstreamRoot), once the notice is acknowledged.
  useEffect(() => startProductAnalytics(), []);

  return (
    <ErrorBoundary scope="root" route="App">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ClickstreamRoot>
          <SafeAreaProvider>
            <TamaguiProvider config={config} defaultTheme={scheme}>
              <Theme name={scheme}>
                <Theme name={themeId}>
                  <AppNavigation dark={scheme === 'dark'} themeId={themeId} />
                </Theme>
              </Theme>
            </TamaguiProvider>
          </SafeAreaProvider>
          {launching ? <LaunchSplashGate onDone={() => setLaunching(false)} /> : null}
        </ClickstreamRoot>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
