import { useMemo } from 'react';
import { Modal } from 'react-native';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { SHEET_SAFE_AREA } from '@/components/DuncitDialog/sheet-body';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { ModalThemeScope } from '@/components/ModalThemeScope';
import { Section, OptionChipRow } from '@/components/home/HomeFilterParts';
import { HomeFilterSheetHeader } from '@/components/home/HomeFilterSheetHeader';
import type { HomeCategory } from '@/hooks/useHomeFeed';
import {
  DATE_OPTIONS,
  PRICE_OPTIONS,
  SORT_OPTIONS,
  activeFilterCount,
  type HomeFilters,
  type SortBy,
} from '@/utils/home-filters';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  open: boolean;
  onClose: () => void;
  categoryChips: HomeCategory[];
  categoryId: string;
  onCategory: (id: string) => void;
  filters: HomeFilters;
  onChange: (next: HomeFilters) => void;
  onReset: () => void;
  /** Off where the screen fixes the order itself — Happening Nearby keeps a
   * stable order so the "See all" jump lands on the right pod, which would make
   * a sort control here do nothing. mWeb twin: FilterBar's showSort. */
  showSort?: boolean;
  /** The order the screen opens in, which does not count as a filter. */
  defaultSort?: SortBy;
}

/** Bottom-sheet filter for the home feed — category / price / when / sort,
 * mirroring mWeb's FilterMenu + FilterBar so both platforms filter identically. */
export function HomeFilterSheet({
  open,
  onClose,
  categoryChips,
  categoryId,
  onCategory,
  filters,
  onChange,
  onReset,
  showSort = true,
  defaultSort,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const count = activeFilterCount(filters, categoryId, defaultSort);
  const allLabel = t('mweb.common.all');

  // Category chips share the generic row: prepend "All" and toggle on re-tap.
  const categoryOptions = useMemo(
    () =>
      [
        ['', allLabel] as const,
        ...categoryChips.map((c) => [c.id, c.level === 'SUB' ? `# ${c.name}` : c.name] as const),
      ] as readonly (readonly [string, string])[],
    [categoryChips, allLabel],
  );

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack
          flex={1}
          justifyContent="flex-end"
          testID="home-filter-sheet"
          onAccessibilityEscape={onClose}
        >
          <YStack
            pressStyle={PRESS_STYLE.surface}
            role="button"
            aria-label={t('mweb.common.closeFilters')}
            onPress={onClose}
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
            backgroundColor="rgba(0,0,0,0.5)"
          />
          <YStack
            backgroundColor="$background"
            borderTopLeftRadius={28}
            borderTopRightRadius={28}
            maxHeight="82%"
          >
            <ModalSafeArea edges={['bottom']} style={SHEET_SAFE_AREA}>
              <HomeFilterSheetHeader onClose={onClose} />
              <ScrollView paddingHorizontal={16}>
                <YStack gap={16} paddingBottom={8}>
                  {categoryChips.length > 0 ? (
                    <Section title={t('mweb.common.category')}>
                      <OptionChipRow
                        layout="scroll"
                        testIDPrefix="filter-cat"
                        options={categoryOptions}
                        value={categoryId}
                        onSelect={(val) => onCategory(val === categoryId ? '' : val)}
                      />
                    </Section>
                  ) : null}
                  <Section title={t('mweb.common.price')}>
                    <OptionChipRow
                      testIDPrefix="filter-price"
                      options={PRICE_OPTIONS}
                      value={filters.price}
                      onSelect={(val) => onChange({ ...filters, price: val })}
                    />
                  </Section>
                  <Section title={t('mweb.home.when')}>
                    <OptionChipRow
                      testIDPrefix="filter-date"
                      options={DATE_OPTIONS}
                      value={filters.date}
                      onSelect={(val) => onChange({ ...filters, date: val })}
                    />
                  </Section>
                  {showSort && (
                    <Section title={t('mweb.home.sortBy')}>
                      <OptionChipRow
                        layout="column"
                        testIDPrefix="filter-sort"
                        options={SORT_OPTIONS}
                        value={filters.sort}
                        onSelect={(val) => onChange({ ...filters, sort: val })}
                      />
                    </Section>
                  )}
                </YStack>
              </ScrollView>
              <XStack gap={12} padding={16}>
                <XStack
                  testID="home-filter-reset"
                  role="button"
                  aria-label={t('mweb.common.resetFilters')}
                  tabIndex={0}
                  onPress={onReset}
                  flex={1}
                  height={52}
                  alignItems="center"
                  justifyContent="center"
                  borderRadius={999}
                  backgroundColor="$soft"
                  opacity={count === 0 ? 0.5 : 1}
                  pressStyle={PRESS_STYLE.control}
                >
                  <Text fontSize={14} fontWeight="600" color="$color">
                    Reset
                  </Text>
                </XStack>
                <XStack
                  testID="home-filter-done"
                  role="button"
                  aria-label={t('mweb.common.applyFilters')}
                  tabIndex={0}
                  onPress={onClose}
                  flex={1}
                  height={52}
                  alignItems="center"
                  justifyContent="center"
                  borderRadius={999}
                  backgroundColor="$primary"
                  pressStyle={PRESS_STYLE.solid}
                >
                  <Text fontSize={14} fontWeight="600" color="$onPrimary">
                    {t('mweb.common.done')}
                  </Text>
                </XStack>
              </XStack>
            </ModalSafeArea>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
