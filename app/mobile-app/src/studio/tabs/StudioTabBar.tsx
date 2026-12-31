import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { StudioTab } from './tabs';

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

interface Props {
  tabs: readonly StudioTab[];
  /** The open tab; one kept without a button leaves the bar with none marked. */
  active: string | undefined;
  onPress: (name: StudioTab['name']) => void;
}

/**
 * The member app's flat, edge-to-edge tab bar look (surface fill, hairline,
 * accent for the open tab) over a studio's own tabs. The studio apps and the
 * Duncit app's Studio draw this one bar.
 */
export function StudioTabBar({ tabs, active, onPress }: Readonly<Props>) {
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
      {tabs.map((tab) => (
        <TabButton
          key={tab.name}
          tab={tab}
          focused={tab.name === active}
          onPress={() => onPress(tab.name)}
        />
      ))}
    </XStack>
  );
}
