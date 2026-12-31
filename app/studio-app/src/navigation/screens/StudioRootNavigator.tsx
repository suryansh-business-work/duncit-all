import { useEffect, type ComponentType } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { screenLayout } from '@/navigation/screenLayout';
import { AccountScreen } from '@/screens/AccountScreen';
import { ForgotPasswordScreen } from '@/screens/ForgotPasswordScreen';
import { IntroScreen } from '@/screens/IntroScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { SignupScreen } from '@/screens/SignupScreen';
import { useAuthStore } from '@/stores/auth.store';
import { useIntroStore } from '@/stores/intro.store';
import {
  AccessErrorScreen,
  CheckingAccessScreen,
} from '@studio/access/AccessStateScreens';
import { NoAccessScreen } from '@studio/access/NoAccessScreen';
import { StudioAccessContext } from '@studio/access/StudioAccessContext';
import { useStudioAccess } from '@studio/access/useStudioAccess';
import { OpenAccountTab, OpenStudioTab } from '@studio/navigation/openTab';
import { stackGroup } from '@studio/navigation/stackGroup';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import { StudioTabs } from '@studio/navigation/StudioTabs';
import { currentStudio } from '@studio/variant/currentStudio';
import type { StudioVariant } from '@studio/variant/studioVariants';
import { DeviceHome } from '@studio/venueSmart/device/DeviceHome';
import { DEVICE_PAIRING_SCREENS } from '@studio/venueSmart/device/routes';
import { useDeviceMode } from '@studio/venueSmart/device/useDeviceMode';
import { RUNTIME_SCREENS } from '@studio/venueSmart/runtime/routes';
import { PLAN_VENUE_SMART_SCREENS } from '@/venueSmart/routes';

import { OPTIONS_ROUTES, memberScreens } from './memberScreens';

const Stack = createNativeStackNavigator<StudioStackParamList>();

// Built once (S6478): a screen list made during render would remount every screen.
const MEMBER_SCREENS = memberScreens();
/** Venue Smart's shared screens plus this app's camera runtime ("Count with this phone"). */
const STUDIO_VENUE_SMART_SCREENS = { ...PLAN_VENUE_SMART_SCREENS, ...RUNTIME_SCREENS };

/** Venue Smart's own screens, in Venue Studio only; each checks its feature flag itself. */
export const venueSmartScreensFor = (variant: StudioVariant) =>
  variant.id === 'venue'
    ? Object.entries(STUDIO_VENUE_SMART_SCREENS).map(([name, component]) => (
        <Stack.Screen key={name} name={name as keyof StudioStackParamList} component={component} />
      ))
    : [];

/** Venue Studio's signed-out pairing screen ("Use as a venue device", the QR's link). */
export const pairingScreensFor = (variant: StudioVariant) =>
  variant.id === 'venue'
    ? Object.entries(DEVICE_PAIRING_SCREENS).map(([name, component]) => (
        <Stack.Screen key={name} name={name as keyof StudioStackParamList} component={component} />
      ))
    : [];

const optionsTo = (component: ComponentType) =>
  OPTIONS_ROUTES.map((route) => (
    <Stack.Screen key={route} name={route as keyof StudioStackParamList} component={component} />
  ));

/** What a partner with access sees: the tabs first, then every member screen. */
const studio = (
  <>
    <Stack.Screen name="Home" component={StudioTabs} />
    <Stack.Screen name="Menu" component={OpenAccountTab} />
    {optionsTo(OpenStudioTab)}
    {venueSmartScreensFor(currentStudio())}
    {MEMBER_SCREENS}
  </>
);

/**
 * Signed in without access: who the app is for and the way to apply first,
 * then the member screens that way runs through (register a venue, the host
 * and club applications, a brand's). "Home" and the studio routes come back here.
 */
const noAccess = (
  <>
    <Stack.Screen name="Home" component={NoAccessScreen} />
    <Stack.Screen name="Menu" component={AccountScreen} />
    {optionsTo(NoAccessScreen)}
    {MEMBER_SCREENS}
  </>
);

const signIn = (
  <>
    <Stack.Screen name="Login" component={LoginScreen} />
    <Stack.Screen name="Intro" component={IntroScreen} />
    <Stack.Screen name="Signup" component={SignupScreen} />
    <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    {pairingScreensFor(currentStudio())}
  </>
);

/**
 * A paired venue device (no account): its job's tabs and the Venue Smart
 * screens they open. No member, Studio or Account screens: those need a user.
 * Its own navigation key: the Venue Smart screens exist for an owner too, and
 * React Navigation keeps an open screen both sets know. With the key, the
 * phone that becomes a camera lands on its Camera tab, not on "Add a camera".
 */
const device = (
  <Stack.Group navigationKey="venue-device">
    <Stack.Screen name="Home" component={DeviceHome} />
    {venueSmartScreensFor(currentStudio())}
  </Stack.Group>
);

const GROUPS = {
  auth: signIn,
  device,
  checking: <Stack.Screen name="StudioGateChecking" component={CheckingAccessScreen} />,
  error: <Stack.Screen name="StudioGateError" component={AccessErrorScreen} />,
  'no-access': noAccess,
  owner: studio,
} as const;

/**
 * A studio app's one stack, gated first by the member app's auth store (the
 * same sign-in as the Duncit app) and then by this app's access check. A
 * paired venue device wins over both: it waits for the saved device session,
 * then shows the device's screens and checks no account.
 */
export function StudioRootNavigator() {
  const token = useAuthStore((s) => s.token);
  const { ready, paired } = useDeviceMode(currentStudio());
  const { access, recheck } = useStudioAccess(paired ? null : token, currentStudio());
  const introSeen = useIntroStore((s) => s.seen);
  const markIntroSeen = useIntroStore((s) => s.markSeen);
  // Somebody signed in, or a paired device, is no first visitor: leaving that lands on sign-in.
  const known = Boolean(token) || paired;
  useEffect(() => {
    if (known) markIntroSeen();
  }, [known, markIntroSeen]);
  // Nothing until the saved device session is read, so a counter tablet never flashes the sign-in.
  if (!ready) return null;
  return (
    <StudioAccessContext.Provider value={recheck}>
      <Stack.Navigator
        // Getting started first, once per install (useStudioAppBoot waits for the stored answer).
        initialRouteName={!known && introSeen === false ? 'Intro' : undefined}
        screenLayout={screenLayout}
        screenOptions={{ headerShown: false, animation: 'none' }}
      >
        {GROUPS[stackGroup(token, access, paired)]}
      </Stack.Navigator>
    </StudioAccessContext.Provider>
  );
}
