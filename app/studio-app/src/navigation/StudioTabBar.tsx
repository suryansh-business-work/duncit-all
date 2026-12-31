import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { STUDIO_TABS } from '@duncit/utils';

import { StudioTabBar as TabBar } from '@/studio/tabs/StudioTabBar';
import type { StudioTab } from '@/studio/tabs/tabs';

/**
 * The shared studio tab bar over this app's tab navigator: a press is announced
 * first, so a listener can keep the tab, and the open tab stays put. A route
 * without a button (Studio and Account under Venue Smart) is not in `tabs`.
 */
export function StudioTabBar({
  state,
  navigation,
  tabs = STUDIO_TABS,
}: Readonly<BottomTabBarProps & { tabs?: readonly StudioTab[] }>) {
  const active = state.routes[state.index]?.name;
  const open = (name: string) => {
    const target = state.routes.find((route) => route.name === name)?.key;
    const event = navigation.emit({ type: 'tabPress', target, canPreventDefault: true });
    if (name !== active && !event.defaultPrevented) navigation.navigate(name);
  };
  return <TabBar tabs={tabs} active={active} onPress={open} />;
}
