import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { OptionChipRow } from '@/components/home/HomeFilterParts';
import { SearchPill } from '@/components/pod-list/SearchPill';
import type { CategoryOption } from '@/hooks/useClubsFilter';
import { useTranslation } from '@/hooks/useTranslation';

interface ClubsSearchFilterProps {
  query: string;
  onQueryChange: (value: string) => void;
  categoryId: string;
  categoryOptions: CategoryOption[];
  onCategoryChange: (id: string) => void;
}

/** Search pill + horizontal category rail above the Clubs list. mWeb twin:
 * ClubsPage's SearchPillField + clubs-page/ClubCategoryChips. */
export function ClubsSearchFilter({
  query,
  onQueryChange,
  categoryId,
  categoryOptions,
  onCategoryChange,
}: Readonly<ClubsSearchFilterProps>) {
  const { t } = useTranslation();
  const options: CategoryOption[] = [['', t('mweb.common.all')], ...categoryOptions];

  return (
    <YStack
      testID="clubs-search-filter"
      gap={spacing.lg}
      paddingHorizontal={spacing.screen}
      paddingTop={spacing.lg}
      // With the list's own top padding: one section gap down to the results.
      paddingBottom={spacing.sm}
    >
      <XStack>
        <SearchPill
          testID="clubs-search-input"
          ariaLabel={t('mweb.common.searchClubs')}
          placeholder={t('mweb.common.searchClubs')}
          value={query}
          onChangeText={onQueryChange}
        />
      </XStack>

      {categoryOptions.length > 0 ? (
        <OptionChipRow
          testIDPrefix="clubs-filter-cat"
          options={options}
          value={categoryId}
          onSelect={onCategoryChange}
          layout="scroll"
          onPage
        />
      ) : null}
    </YStack>
  );
}
