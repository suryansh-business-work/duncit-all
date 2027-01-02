import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  testID: string;
  search: string;
  onSearch: (value: string) => void;
  /** How many filters are on — drawn as a badge on the filter button. */
  filterCount: number;
  onFilters: () => void;
}

/** The search pill and the round filter button beside it. mWeb twin: the
 * search row of HostPodsTabPage. */
export function HostPodsSearchRow({
  testID,
  search,
  onSearch,
  filterCount,
  onFilters,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink, muted, onPrimary } = useThemeColors();
  const filtering = filterCount > 0;
  return (
    <XStack alignItems="center" gap={12}>
      <XStack
        flex={1}
        alignItems="center"
        gap={8}
        height={52}
        borderRadius={26}
        backgroundColor="$surface"
        borderWidth={1}
        borderColor="$cardBorder"
        paddingHorizontal={16}
      >
        <MaterialIcons name="search" size={20} color={muted} />
        <Input
          testID={`${testID}-search`}
          flex={1}
          borderWidth={0}
          backgroundColor="transparent"
          value={search}
          onChangeText={onSearch}
          placeholder={t('studioMenu.pods.searchLabel')}
          aria-label={t('studioMenu.pods.searchLabel')}
          autoCapitalize="none"
          returnKeyType="search"
        />
      </XStack>
      <YStack
        testID={`${testID}-filters`}
        role="button"
        tabIndex={0}
        aria-label={
          filtering
            ? t('studioMenu.pods.filterCount', { vars: { count: filterCount } })
            : t('studioMenu.pods.filter')
        }
        onPress={onFilters}
        width={52}
        height={52}
        borderRadius={26}
        alignItems="center"
        justifyContent="center"
        backgroundColor={filtering ? '$primary' : '$surface'}
        borderWidth={1}
        borderColor={filtering ? '$primary' : '$cardBorder'}
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="filter-list" size={22} color={filtering ? onPrimary : ink} />
        {filtering ? (
          <Text fontSize={10} fontWeight="700" color="$onPrimary" lineHeight={12}>
            {filterCount}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}
