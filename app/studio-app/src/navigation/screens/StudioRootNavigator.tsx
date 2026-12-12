import type { ComponentType } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { screenLayout } from '@/navigation/screenLayout';
import { AccountScreen } from '@/screens/AccountScreen';
import { ForgotPasswordScreen } from '@/screens/ForgotPasswordScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { SignupScreen } from '@/screens/SignupScreen';
import { useAuthStore } from '@/stores/auth.store';
import {
  AccessErrorScreen,
  CheckingAccessScreen,
  NoAccessScreen,
} from '@studio/access/AccessStateScreens';
import { StudioAccessContext } from '@studio/access/StudioAccessContext';
import { useStudioAccess } from '@studio/access/useStudioAccess';
import { OpenAccountTab, OpenStudioTab } from '@studio/navigation/openTab';
import { stackGroup } from '@studio/navigation/stackGroup';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import { StudioTabs } from '@studio/navigation/StudioTabs';
import { currentStudio } from '@studio/variant/currentStudio';

import { OPTIONS_ROUTES, memberScreens } from './memberScreens';

const Stack = createNativeStackNavigator<StudioStackParamList>();

// Built once (S6478): a screen list made during render would remount every screen.
const MEMBER_SCREENS = memberScreens();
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
    {MEMBER_SCREENS}
  </>
);

/**
 * Signed in without access: who the app is for and the way to apply first,
 * then the member screens that way runs through (register a venue, the host
 * and club applications, Earn). "Home" and the studio routes come back here.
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
    <Stack.Screen name="Signup" component={SignupScreen} />
    <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
  </>
);

const GROUPS = {
  auth: signIn,
  checking: <Stack.Screen name="StudioGateChecking" component={CheckingAccessScreen} />,
  error: <Stack.Screen name="StudioGateError" component={AccessErrorScreen} />,
  'no-access': noAccess,
  owner: studio,
} as const;

/**
 * A studio app's one stack, gated first by the member app's auth store (the
 * same sign-in as the Duncit app) and then by this app's access check.
 */
export function StudioRootNavigator() {
  const token = useAuthStore((s) => s.token);
  const { access, recheck } = useStudioAccess(token, currentStudio());
  return (
    <StudioAccessContext.Provider value={recheck}>
      <Stack.Navigator
        screenLayout={screenLayout}
        screenOptions={{ headerShown: false, animation: 'none' }}
      >
        {GROUPS[stackGroup(token, access)]}
      </Stack.Navigator>
    </StudioAccessContext.Provider>
  );
}
