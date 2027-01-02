import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface PillProps {
  testID: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  ariaLabel: string;
  active?: boolean;
  count?: number;
  onPress: () => void;
}

/** One soft half-width pill; green while active, with a coral count badge. */
function Pill({
  testID,
  icon,
  label,
  ariaLabel,
  active = false,
  count = 0,
  onPress,
}: Readonly<PillProps>) {
  const { color, onPrimary } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onPress={onPress}
      flex={1}
      alignItems="center"
      justifyContent="center"
      gap={8}
      height={44}
      borderRadius={999}
      backgroundColor={active ? '$primary' : '$soft'}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={18} color={active ? onPrimary : color} />
      <Text fontSize={14} fontWeight="600" color={active ? '$onPrimary' : '$color'}>
        {label}
      </Text>
      {count > 0 ? (
        <YStack
          position="absolute"
          top={-4}
          right={0}
          minWidth={18}
          height={18}
          paddingHorizontal={4}
          borderRadius={9}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$accent"
        >
          <Text fontSize={10} fontWeight="600" color="$onPrimary">
            {count}
          </Text>
        </YStack>
      ) : null}
    </XStack>
  );
}

interface Props {
  onFilter: () => void;
  onSort: () => void;
  filterTestID: string;
  sortTestID: string;
  /** Turns the Filter pill green while a filter is applied. */
  filterActive?: boolean;
  /** Applied-filter count, shown as a badge on the Filter pill. */
  filterCount?: number;
  /** Sits after the two pills (e.g. the ordering explainer). */
  trailing?: ReactNode;
}

/** The Filter + Sort row under a search field. mWeb twin:
 * components/FilterSortPills. */
export function FilterSortPills({
  onFilter,
  onSort,
  filterTestID,
  sortTestID,
  filterActive,
  filterCount,
  trailing,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack gap={8} alignItems="center">
      <Pill
        testID={filterTestID}
        icon="tune"
        label={t('mweb.common.filter')}
        ariaLabel={t('mweb.common.filter')}
        active={filterActive}
        count={filterCount}
        onPress={onFilter}
      />
      <Pill
        testID={sortTestID}
        icon="swap-vert"
        label={t('mweb.common.sort')}
        ariaLabel={t('mweb.common.sort')}
        onPress={onSort}
      />
      {trailing}
    </XStack>
  );
}
