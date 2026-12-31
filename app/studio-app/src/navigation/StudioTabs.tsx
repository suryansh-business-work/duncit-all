import type { ComponentType } from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { venueSmartFlagReader } from '@duncit/utils';

import { usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { usePushNotificationDeepLink } from '@/hooks/usePushNotificationDeepLink';
import { tabScreenLayout } from '@/navigation/screenLayout';
import { AccountTabScreen } from '@studio/screens/AccountTabScreen';
import { DashboardScreen } from '@studio/screens/DashboardScreen';
import { StudioScreen } from '@studio/screens/StudioScreen';
import { MoreTabScreen } from '@studio/venueSmart/more/MoreTabScreen';
import {
  OrdersTabScreen,
  PosTabScreen,
  TablesTabScreen,
} from '@studio/venueSmart/tabs/VenueSmartTabScreens';
import { currentStudio } from '@studio/variant/currentStudio';
import { DEVICE_CAMERA_SCREEN } from '@studio/venueSmart/device/cameraScreen';
import { useVenueDevice } from '@studio/venueSmart/device/deviceSession.store';
import { ThisDeviceScreen } from '@studio/venueSmart/device/ThisDeviceScreen';

import {
  deviceTabsFor,
  tabsFor,
  type StudioTab,
  type StudioTabParamList,
} from '@/studio/tabs/tabs';
import { StudioTabBar } from './StudioTabBar';

const Tab = createBottomTabNavigator<StudioTabParamList>();

const TAB_SCREENS: Readonly<Record<keyof StudioTabParamList, ComponentType>> = {
  HomeTab: DashboardScreen,
  OrdersTab: OrdersTabScreen,
  PosTab: PosTabScreen,
  TablesTab: TablesTabScreen,
  MoreTab: MoreTabScreen,
  StudioTab: StudioScreen,
  AccountTab: AccountTabScreen,
  CameraTab: DEVICE_CAMERA_SCREEN,
  DeviceTab: ThisDeviceScreen,
};

const tabBarFor = (tabs: readonly StudioTab[]) =>
  function renderTabBar(props: BottomTabBarProps) {
    return <StudioTabBar {...props} tabs={tabs} />;
  };

/**
 * Dashboard (the default), Studio and Account — the signed-in partner's home.
 * Venue Studio with any Venue Smart feature on shows Home, Orders, POS,
 * Tables and More instead (see tabsFor); Studio and Account then open from More.
 * A paired venue device shows its job's tabs and "This device" (deviceTabsFor),
 * and a new job from the owner swaps them at once.
 */
export function StudioTabs() {
  // A push notification tapped while the app was closed opens its screen.
  usePushNotificationDeepLink();
  const isOn = venueSmartFlagReader(usePublicFeatureFlags());
  const device = useVenueDevice();
  const { tabs, hidden } = device
    ? deviceTabsFor(device.role, isOn)
    : tabsFor(currentStudio(), isOn);
  const names = [...tabs.map((tab) => tab.name), ...hidden];
  return (
    <Tab.Navigator
      // A new layout (a feature switched on or off) starts the tabs afresh.
      key={names.join('|')}
      screenOptions={{ headerShown: false, animation: 'none' }}
      screenLayout={tabScreenLayout}
      tabBar={tabBarFor(tabs)}
    >
      {names.map((name) => (
        <Tab.Screen key={name} name={name} component={TAB_SCREENS[name]} />
      ))}
    </Tab.Navigator>
  );
}
