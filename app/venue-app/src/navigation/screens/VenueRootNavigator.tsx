import type { ComponentType } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { screenLayout } from '@/navigation/screenLayout';
import { AccountScreen } from '@/screens/AccountScreen';
import { ForgotPasswordScreen } from '@/screens/ForgotPasswordScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { RegisterVenueScreen } from '@/screens/RegisterVenueScreen';
import { SignupScreen } from '@/screens/SignupScreen';
import { useAuthStore } from '@/stores/auth.store';
import {
  AccessErrorScreen,
  CheckingAccessScreen,
  NoVenueScreen,
} from '@venue/access/AccessStateScreens';
import { useVenueOwnerAccess } from '@venue/access/useVenueOwnerAccess';
import { VenueAccessContext } from '@venue/access/VenueAccessContext';
import { OpenAccountTab, OpenStudioTab } from '@venue/navigation/openTab';
import { stackGroup } from '@venue/navigation/stackGroup';
import type { VenueStackParamList } from '@venue/navigation/VenueStackParamList';
import { VenueTabs } from '@venue/navigation/VenueTabs';

import { SHARED_ROUTES } from './sharedRoutes';
import { VENUE_STUDIO_ROUTES } from './studioRoutes';

const Stack = createNativeStackNavigator<VenueStackParamList>();

/** Registers a table of member screens under their member route names. */
function screensOf(table: Readonly<Record<string, ComponentType<object>>>) {
  return Object.entries(table).map(([name, component]) => (
    <Stack.Screen key={name} name={name as keyof VenueStackParamList} component={component} />
  ));
}

/** What a signed-in owner sees: the tabs, every venue page and the shared pages. */
const studio = (
  <>
    <Stack.Screen name="Home" component={VenueTabs} />
    <Stack.Screen name="VenueOptions" component={OpenStudioTab} />
    <Stack.Screen name="Menu" component={OpenAccountTab} />
    {screensOf(VENUE_STUDIO_ROUTES)}
    {screensOf(SHARED_ROUTES)}
  </>
);

/** Signed in without a venue: the explanation, the venue application and the account pages. */
const noVenue = (
  <>
    <Stack.Screen name="NoVenue" component={NoVenueScreen} />
    <Stack.Screen name="RegisterVenue" component={RegisterVenueScreen} />
    <Stack.Screen name="Account" component={AccountScreen} />
    <Stack.Screen name="Profile" component={ProfileScreen} />
  </>
);

const signIn = (
  <>
    <Stack.Screen name="Login" component={LoginScreen} />
    <Stack.Screen name="Signup" component={SignupScreen} />
    <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
  </>
);

const GROUPS = {
  auth: signIn,
  checking: <Stack.Screen name="VenueGateChecking" component={CheckingAccessScreen} />,
  error: <Stack.Screen name="VenueGateError" component={AccessErrorScreen} />,
  'no-venue': noVenue,
  owner: studio,
} as const;

/**
 * Venue Studio's one stack, gated first by the member app's auth store (the
 * same sign-in as the Duncit app) and then by the venue-owner check.
 */
export function VenueRootNavigator() {
  const token = useAuthStore((s) => s.token);
  const { access, recheck } = useVenueOwnerAccess(token);
  return (
    <VenueAccessContext.Provider value={recheck}>
      <Stack.Navigator
        screenLayout={screenLayout}
        screenOptions={{ headerShown: false, animation: 'none' }}
      >
        {GROUPS[stackGroup(token, access)]}
      </Stack.Navigator>
    </VenueAccessContext.Provider>
  );
}
