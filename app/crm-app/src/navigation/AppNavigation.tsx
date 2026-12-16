import { NavigationContainer } from '@react-navigation/native';

import { navigationTheme } from './chrome';
import { DEFAULT_CRM_THEME, accentOf } from '@/theme/colorThemes';
import { linking } from './linking';
import { navigationRef } from './navigationRef';
import { AiLimitGate } from '@/screens/ai-usage/AiLimitGate';
import { AnalyticsNotice } from '@/screens/analytics/AnalyticsNotice';
import { BackgroundJobsBar } from '@/screens/background-jobs/BackgroundJobsBar';
import { CallDock } from '@/screens/call/CallDock';
import { VoipBridge } from '@/screens/call/VoipBridge';
import { WaExtractionBanner } from '@/screens/whatsapp-generator/extraction/WaExtractionBanner';
import { trackCurrentScreen } from '@/services/product-analytics';
import { RootNavigator } from './RootNavigator';

const THEMES = new Map<string, ReturnType<typeof navigationTheme>>();

/** React Navigation's theme for a mode and colour theme, built once per pair. */
function themeFor(dark: boolean, themeId: string) {
  const key = `${dark ? 'dark' : 'light'}_${themeId}`;
  let theme = THEMES.get(key);
  if (!theme) {
    const mode = dark ? 'dark' : 'light';
    theme = navigationTheme(mode, accentOf(themeId, mode));
    THEMES.set(key, theme);
  }
  return theme;
}

/**
 * The navigator in the mode's colours. The status-bar icons are set where the
 * ground under them is known: light over the red app bar (RootNavigator), by
 * mode on the sign-in screens (AuthLayout) and over the side menu.
 */
export function AppNavigation({
  dark,
  themeId = DEFAULT_CRM_THEME,
}: Readonly<{ dark: boolean; themeId?: string }>) {
  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      theme={themeFor(dark, themeId)}
      // Usage analytics: a screen view per route (by its name), after the notice was acknowledged.
      onReady={trackCurrentScreen}
      onStateChange={trackCurrentScreen}
    >
      {/* A live call stays in reach on every screen, under all of them. */}
      <CallDock>
        <RootNavigator />
        {/* A WhatsApp extraction keeps reporting on every screen until it ends. */}
        <WaExtractionBanner />
        {/* Bulk deletes, re-scores and bulk checks this person started, until they end. */}
        <BackgroundJobsBar />
      </CallDock>
      {/* Talking from the app: the hidden calling page, signed in while calling is offered. */}
      <VoipBridge />
      {/* "AI usage limit reached", raised by any AI call on any screen. */}
      <AiLimitGate />
      {/* The one-time usage-analytics notice after sign-in. */}
      <AnalyticsNotice />
    </NavigationContainer>
  );
}
