import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { HomeFilterButton } from '@/components/home/HomeFilterButton';
import { AIRY_SPACE, UI_SIZE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  /** Active filters — the badge on the round button. */
  filterCount: number;
  /** No clubs/pods to filter. */
  filterDisabled: boolean;
  /** Opens the Search screen, as the header's search button did. */
  onSearch: () => void;
  onOpenFilters: () => void;
}

/** Home's first row: the pill search launcher with the filter button inside its
 * right end (laid over it, not nested, so each is its own button). mWeb twin:
 * HomeSearchRow. */
export function HomeSearchRow({
  filterCount,
  filterDisabled,
  onSearch,
  onOpenFilters,
}: Readonly<Props>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  return (
    <XStack position="relative" marginHorizontal={AIRY_SPACE.gutter}>
      {/* The flex lives on this wrapper, not the pill: a running tour wraps its
          target in a plain View, which would collapse a flexed child. */}
      <YStack flex={1}>
        <TourAnchor tour="home" anchor="home-search">
          <XStack
            testID="home-search"
            role="button"
            aria-label={t('mweb.appHeader.searchPods')}
            tabIndex={0}
            onPress={onSearch}
            height={UI_SIZE.control}
            alignItems="center"
            gap={16}
            paddingLeft={16}
            paddingRight={UI_SIZE.control + 8}
            borderRadius={999}
            borderWidth={1}
            borderColor="$cardBorder"
            backgroundColor="$surface"
            pressStyle={PRESS_STYLE.surface}
          >
            <MaterialIcons name="search" size={24} color={muted} />
            <Text flex={1} fontSize={16} color="$muted" numberOfLines={1}>
              {t('mweb.home.searchPods')}
            </Text>
          </XStack>
        </TourAnchor>
      </YStack>
      <YStack position="absolute" right={4} top={4}>
        <TourAnchor tour="home" anchor="home-filters">
          <HomeFilterButton
            inline
            count={filterCount}
            disabled={filterDisabled}
            onPress={onOpenFilters}
          />
        </TourAnchor>
      </YStack>
    </XStack>
  );
}
