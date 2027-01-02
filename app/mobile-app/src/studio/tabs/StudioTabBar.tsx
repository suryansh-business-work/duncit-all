import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, YStack } from 'tamagui';
import { dock } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { FloatingDock } from '@/components/BottomNav/FloatingDock';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { StudioTab } from './tabs';

/** One tab: its glyph and label stand out while it is the open one. */
function TabButton({
  tab,
  focused,
  onPress,
}: Readonly<{ tab: StudioTab; focused: boolean; onPress: () => void }>) {
  const { t } = useStudioCopy();
  const { color, muted } = useThemeColors();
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
      height={dock.height - dock.padding * 2}
      justifyContent="center"
      alignItems="center"
    >
      <YStack height={dock.iconBox} width={44} justifyContent="center" alignItems="center">
        <MaterialIcons name={tab.icon} size={dock.icon} color={focused ? color : muted} />
      </YStack>
      <Text
        color={focused ? '$color' : '$muted'}
        fontSize={dock.labelSize}
        lineHeight={dock.labelLine}
        fontWeight="600"
      >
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
 * The member app's floating tab bar over a studio's own tabs. The studio apps
 * and the Duncit app's Studio draw this one bar.
 */
export function StudioTabBar({ tabs, active, onPress }: Readonly<Props>) {
  const insets = useSafeAreaInsets();
  return (
    <YStack position="absolute" bottom={insets.bottom + dock.gap} left={0} right={0}>
      <FloatingDock
        testID="studio-tab-bar"
        index={tabs.findIndex((tab) => tab.name === active)}
        count={tabs.length}
      >
        {tabs.map((tab) => (
          <TabButton
            key={tab.name}
            tab={tab}
            focused={tab.name === active}
            onPress={() => onPress(tab.name)}
          />
        ))}
      </FloatingDock>
    </YStack>
  );
}
