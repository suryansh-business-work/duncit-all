import { NavigationContainer } from '@react-navigation/native';

import { navigationTheme } from './chrome';
import { linking } from './linking';
import { navigationRef } from './navigationRef';
import { AiLimitGate } from '@/screens/ai-usage/AiLimitGate';
import { BackgroundJobsBar } from '@/screens/background-jobs/BackgroundJobsBar';
import { CallDock } from '@/screens/call/CallDock';
import { WaExtractionBanner } from '@/screens/whatsapp-generator/extraction/WaExtractionBanner';
import { RootNavigator } from './RootNavigator';

const THEMES = { light: navigationTheme('light'), dark: navigationTheme('dark') };

/**
 * The navigator in the mode's colours. The status-bar icons are set where the
 * ground under them is known: light over the red app bar (RootNavigator), by
 * mode on the sign-in screens (AuthLayout) and over the side menu.
 */
export function AppNavigation({ dark }: Readonly<{ dark: boolean }>) {
  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      theme={dark ? THEMES.dark : THEMES.light}
    >
      {/* A live call stays in reach on every screen, under all of them. */}
      <CallDock>
        <RootNavigator />
        {/* A WhatsApp extraction keeps reporting on every screen until it ends. */}
        <WaExtractionBanner />
        {/* Bulk deletes, re-scores and bulk checks this person started, until they end. */}
        <BackgroundJobsBar />
      </CallDock>
      {/* "AI usage limit reached", raised by any AI call on any screen. */}
      <AiLimitGate />
    </NavigationContainer>
  );
}
