import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { usePushNotificationDeepLink } from '@/hooks/usePushNotificationDeepLink';
import { tabScreenLayout } from '@/navigation/screenLayout';
import { AccountTabScreen } from '@venue/screens/AccountTabScreen';
import { DashboardScreen } from '@venue/screens/DashboardScreen';
import { StudioScreen } from '@venue/screens/StudioScreen';

import type { VenueTabParamList } from './tabs';
import { VenueTabBar } from './VenueTabBar';

const Tab = createBottomTabNavigator<VenueTabParamList>();
const renderTabBar = (props: BottomTabBarProps) => <VenueTabBar {...props} />;

/** Dashboard (the default), Studio and Account — the signed-in owner's home. */
export function VenueTabs() {
  // A push notification tapped while the app was closed opens its screen.
  usePushNotificationDeepLink();
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false, animation: 'none' }}
      screenLayout={tabScreenLayout}
      tabBar={renderTabBar}
    >
      <Tab.Screen name="HomeTab" component={DashboardScreen} />
      <Tab.Screen name="StudioTab" component={StudioScreen} />
      <Tab.Screen name="AccountTab" component={AccountTabScreen} />
    </Tab.Navigator>
  );
}
