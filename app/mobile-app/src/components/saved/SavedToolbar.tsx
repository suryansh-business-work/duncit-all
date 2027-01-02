import { FilterSortPills } from '@/components/FilterSortPills';

interface Props {
  filterCount: number;
  onFilter: () => void;
  onSort: () => void;
}

/** The Filter + Sort pills under the Saved Items search. Filter carries a coral
 * count badge while a Super/Category/Sub filter is applied. mWeb twin:
 * SavedItemsToolbar. */
export function SavedToolbar({ filterCount, onFilter, onSort }: Readonly<Props>) {
  return (
    <FilterSortPills
      filterTestID="saved-filter-button"
      sortTestID="saved-sort-button"
      filterCount={filterCount}
      onFilter={onFilter}
      onSort={onSort}
    />
  );
}
