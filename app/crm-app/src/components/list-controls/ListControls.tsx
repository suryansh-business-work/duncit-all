import { useState, type ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { IconButton } from '@/components/mobile/IconButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { ListFiltersForm } from '@/forms/list-filters';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { ActiveFilters } from './ActiveFilters';
import { isFilterable, isSortable, type ListField } from './listFields';
import { SortSheet } from './SortSheet';
import type { ListControlsState } from './useListControls';

interface Props {
  fields: readonly ListField[];
  controls: ListControlsState;
  searchPlaceholder: string;
  /** Anything else on the row: a list's ⋮ tools. */
  trailing?: ReactNode;
  testID: string;
}

const BADGE = 18;

/** How many filters are on, over the filter button's corner (the button's label says it too). */
function CountBadge({ count, testID }: Readonly<{ count: number; testID: string }>) {
  return (
    <YStack
      position="absolute"
      top={2}
      right={2}
      minWidth={BADGE}
      height={BADGE}
      paddingHorizontal="$1"
      borderRadius={BADGE / 2}
      backgroundColor="$primary"
      alignItems="center"
      justifyContent="center"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <Text color="$onPrimary" fontSize="$1" fontWeight="700">
        {count}
      </Text>
    </YStack>
  );
}

/**
 * A portal table's search, sort and filters above a phone list: the search box,
 * a sort button, a filter button with how many are on, and the filters in
 * force as chips. The fields are the table's own columns.
 */
export function ListControls({
  fields,
  controls,
  searchPlaceholder,
  trailing,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<'sort' | 'filters' | null>(null);
  const { sort, filters } = controls;
  const close = () => setSheet(null);
  const sortable = fields.filter(isSortable);
  const filterable = fields.filter(isFilterable);
  const sorted = sortable.find((field) => field.field === sort?.field);
  const sortedKey =
    sort?.dir === 'desc' ? 'crmApp.listControls.sortedDesc' : 'crmApp.listControls.sortedAsc';
  const sortLabel = sorted
    ? t(sortedKey, { vars: { field: sorted.label } })
    : t('crmApp.leadList.sortBy');
  const filtersLabel =
    filters.length > 0
      ? `${t('shell.table.filters')} (${filters.length})`
      : t('shell.table.filters');
  return (
    <YStack gap="$2">
      <XStack alignItems="center" gap="$1">
        <YStack flex={1}>
          <SearchBar
            value={controls.search}
            onChange={controls.setSearch}
            placeholder={searchPlaceholder}
            testID={`${testID}-search`}
          />
        </YStack>
        <IconButton
          icon={{ name: 'sort' }}
          label={sortLabel}
          variant={sorted ? 'filled' : 'plain'}
          onPress={() => setSheet('sort')}
          testID={`${testID}-sort`}
        />
        <YStack>
          <IconButton
            icon={{ name: 'tune' }}
            label={filtersLabel}
            variant={filters.length > 0 ? 'filled' : 'plain'}
            onPress={() => setSheet('filters')}
            testID={`${testID}-filters`}
          />
          {filters.length > 0 ? (
            <CountBadge count={filters.length} testID={`${testID}-filter-count`} />
          ) : null}
        </YStack>
        {trailing}
      </XStack>
      <ActiveFilters
        fields={fields}
        filters={filters}
        onChange={controls.setFilters}
        testID={`${testID}-active`}
      />
      <SortSheet
        open={sheet === 'sort'}
        fields={sortable}
        sort={sort}
        onChange={controls.setSort}
        onClose={close}
        testID={`${testID}-sort-sheet`}
      />
      <TabSheet
        open={sheet === 'filters'}
        title={t('shell.table.filters')}
        onClose={close}
        testID={`${testID}-filters-sheet`}
      >
        <ListFiltersForm
          fields={filterable}
          filters={filters}
          onApply={(next) => {
            controls.setFilters(next);
            close();
          }}
          testID={`${testID}-filter`}
        />
      </TabSheet>
    </YStack>
  );
}
