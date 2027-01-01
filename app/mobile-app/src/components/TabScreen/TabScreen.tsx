import type { ReactNode } from 'react';
import { useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { YStack } from 'tamagui';

import { AppBackground } from '@/components/AppBackground';
import { BarScrollProvider } from '@/components/BottomNav';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { AppHeader } from '@/components/AppHeader';
import { SuperCategoryTabs } from '@/components/SuperCategoryTabs';
import { useComingSoonCity } from '@/hooks/useComingSoonCity';
import type { TabParamList } from '@/navigation/tabs';

const HOME_TAB: keyof TabParamList = 'HomeTab';
/** The cart holds products from every super category — nothing to narrow. */
const CART_TAB: keyof TabParamList = 'Cart';

/** The tabs whose page the bottom menu makes way for. */
const READING_TABS: readonly (keyof TabParamList)[] = ['HomeTab', 'Clubs', 'Venues'];

/** Shared scaffold for the bottom-tab screens, in mWeb's order: the page
 * ground, then the app header, the super-category switch and the tab's
 * content (which fills the rest, above the floating bottom nav). The opaque
 * ground keeps each tab from showing through the others on web (where
 * inactive tabs stay mounted). */
export function TabScreen({ testID, children }: Readonly<{ testID: string; children: ReactNode }>) {
  const route = useRoute();
  const home = route.name === HOME_TAB;
  // A "Coming soon" city has nothing for the switch to narrow until it launches.
  const comingSoon = useComingSoonCity();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <AppHeader home={home} />
        {(home && comingSoon) || route.name === CART_TAB ? null : (
          <SuperCategoryTabs large={home} />
        )}
        <KeyboardScreen flush>
          <BarScrollProvider on={READING_TABS.some((name) => name === route.name)}>
            {children}
          </BarScrollProvider>
        </KeyboardScreen>
      </SafeAreaView>
    </YStack>
  );
}
