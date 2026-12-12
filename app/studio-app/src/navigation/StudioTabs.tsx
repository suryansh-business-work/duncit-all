import type { ComponentType } from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { usePushNotificationDeepLink } from '@/hooks/usePushNotificationDeepLink';
import { tabScreenLayout } from '@/navigation/screenLayout';
import { AccountTabScreen } from '@studio/screens/AccountTabScreen';
import { DashboardScreen } from '@studio/screens/DashboardScreen';
import { StudioScreen } from '@studio/screens/StudioScreen';
import { currentStudio } from '@studio/variant/currentStudio';

import { tabsFor, type StudioTabParamList } from './tabs';
import { StudioTabBar } from './StudioTabBar';

const Tab = createBottomTabNavigator<StudioTabParamList>();
const renderTabBar = (props: BottomTabBarProps) => <StudioTabBar {...props} />;

const TAB_SCREENS: Readonly<Record<keyof StudioTabParamList, ComponentType>> = {
  HomeTab: DashboardScreen,
  StudioTab: StudioScreen,
  AccountTab: AccountTabScreen,
};

/** Dashboard (the default), Studio and Account — the signed-in partner's home. */
export function StudioTabs() {
  // A push notification tapped while the app was closed opens its screen.
  usePushNotificationDeepLink();
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false, animation: 'none' }}
      screenLayout={tabScreenLayout}
      tabBar={renderTabBar}
    >
      {tabsFor(currentStudio()).map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name} component={TAB_SCREENS[tab.name]} />
      ))}
    </Tab.Navigator>
  );
}
