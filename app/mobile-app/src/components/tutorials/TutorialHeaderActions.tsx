import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface HeaderButtonProps {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  expanded?: boolean;
  /** The number on the button; nothing at zero. */
  badge?: number;
  onPress: () => void;
}

function HeaderButton({
  testID,
  icon,
  label,
  expanded,
  badge = 0,
  onPress,
}: Readonly<HeaderButtonProps>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-expanded={expanded}
      onPress={onPress}
      pressStyle={PRESS_STYLE.control}
      hitSlop={2}
      width={40}
      height={40}
      borderRadius={20}
      borderWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$surface"
      alignItems="center"
      justifyContent="center"
    >
      <MaterialIcons name={icon} size={20} color={color} />
      {badge > 0 ? (
        <YStack
          position="absolute"
          top={-4}
          right={-4}
          minWidth={18}
          height={18}
          paddingHorizontal={4}
          borderRadius={9}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$primary"
        >
          <Text fontSize={11} fontWeight="700" color="$onPrimary">
            {badge}
          </Text>
        </YStack>
      ) : null}
    </XStack>
  );
}

interface Props {
  searchOpen: boolean;
  filterCount: number;
  onToggleSearch: () => void;
  onOpenFilters: () => void;
}

/** Search and filters beside the Learnings title. */
export function TutorialHeaderActions({
  searchOpen,
  filterCount,
  onToggleSearch,
  onOpenFilters,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack gap={8}>
      <HeaderButton
        testID="tutorials-open-search"
        icon={searchOpen ? 'close' : 'search'}
        label={searchOpen ? t('mweb.tutorials.closeSearch') : t('mweb.tutorials.openSearch')}
        expanded={searchOpen}
        onPress={onToggleSearch}
      />
      <HeaderButton
        testID="tutorials-open-filters"
        icon="tune"
        label={
          filterCount > 0
            ? t('mweb.tutorials.openFiltersCount', { vars: { count: filterCount } })
            : t('mweb.tutorials.openFilters')
        }
        badge={filterCount}
        onPress={onOpenFilters}
      />
    </XStack>
  );
}
