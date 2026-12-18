import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { STUDIO_TABS, type StudioTab } from './tabs';

/** One tab: its glyph and label in the accent while it is the open one. */
function TabButton({
  tab,
  focused,
  onPress,
}: Readonly<{ tab: StudioTab; focused: boolean; onPress: () => void }>) {
  const { t } = useStudioCopy();
  const { accent, muted } = useThemeColors();
  const label = t(tab.labelKey);
  return (
    <YStack
      testID={`studio-tab-${tab.name}`}
      role="tab"
      aria-label={label}
      aria-selected={focused}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.control}
      flex={1}
      gap={2}
      paddingVertical={4}
      alignItems="center"
    >
      <YStack height={28} width={44} justifyContent="center" alignItems="center">
        <MaterialIcons name={tab.icon} size={24} color={focused ? accent : muted} />
      </YStack>
      <Text color={focused ? '$accent' : '$muted'} fontSize={11} fontWeight="600">
        {label}
      </Text>
    </YStack>
  );
}

/**
 * The member app's flat, edge-to-edge tab bar look (surface fill, hairline,
 * accent for the open tab) over the studio app's own tabs. A route without a
 * button (Studio and Account under Venue Smart, opened from More) is skipped.
 */
export function StudioTabBar({
  state,
  navigation,
  tabs = STUDIO_TABS,
}: Readonly<BottomTabBarProps & { tabs?: readonly StudioTab[] }>) {
  const insets = useSafeAreaInsets();
  return (
    <XStack
      testID="studio-tab-bar"
      role="tablist"
      position="absolute"
      bottom={0}
      left={0}
      right={0}
      paddingTop={6}
      paddingBottom={insets.bottom + 6}
      backgroundColor="$surface"
      borderTopWidth={1}
      borderColor="$cardBorder"
    >
      {state.routes.map((route, index) => {
        const tab = tabs.find((candidate) => candidate.name === route.name);
        if (!tab) return null;
        const focused = index === state.index;
        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };
        return <TabButton key={route.key} tab={tab} focused={focused} onPress={onPress} />;
      })}
    </XStack>
  );
}
