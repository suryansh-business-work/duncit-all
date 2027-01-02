import { useState } from 'react';
import { Menu, MenuItem, Popover, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import FilterSortPills from '../../components/FilterSortPills';
import SearchPillField from '../pod-list/SearchPillField';
import type { SavedCategory } from './queries';
import {
  SAVED_SORTS,
  activeSavedFilterCount,
  categoriesUnder,
  subsUnder,
  superCategories,
  type SavedFilters,
} from './savedItemsFilter';
import { useTranslation } from '../../i18n/useTranslation';
import { testIdProps } from '../../utils/testIdProps';

interface LevelSelectProps {
  label: string;
  value: string;
  options: readonly SavedCategory[];
  disabled?: boolean;
  helper?: string;
  onChange: (id: string) => void;
  testId: string;
}

/** One level of the Super → Category → Sub cascade. Hoisted (S6478). */
function LevelSelect({ label, value, options, disabled, helper, onChange, testId }: Readonly<LevelSelectProps>) {
  return (
    <TextField
      data-testid={testId}
      select
      fullWidth
      size="small"
      label={label}
      value={value}
      disabled={disabled}
      helperText={helper}
      onChange={(event) => onChange(event.target.value)}
    >
      <MenuItem value="">All</MenuItem>
      {options.map((option) => (
        <MenuItem key={option.id} value={option.id} data-testid={`${testId}-option-${option.id}`}>
          {option.name}
        </MenuItem>
      ))}
    </TextField>
  );
}

interface Props {
  search: string;
  onSearch: (value: string) => void;
  filters: SavedFilters;
  onFilters: (next: SavedFilters) => void;
  categories: readonly SavedCategory[];
}

/** Saved Items toolbar: debounced search input + a Super→Category→Sub filter
 * popover + a sort menu. All selections drive the server-side query. */
export default function SavedItemsToolbar({ search, onSearch, filters, onFilters, categories }: Readonly<Props>) {
  const { t } = useTranslation();
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [sortAnchor, setSortAnchor] = useState<HTMLElement | null>(null);
  const filterCount = activeSavedFilterCount(filters);

  const setSuper = (superId: string) => onFilters({ ...filters, superId, categoryId: '', subId: '' });
  const setCategory = (categoryId: string) => onFilters({ ...filters, categoryId, subId: '' });
  const setSub = (subId: string) => onFilters({ ...filters, subId });
  const resetCategory = () => onFilters({ ...filters, superId: '', categoryId: '', subId: '' });

  return (
    <Stack data-testid="saved-items-toolbar" spacing={1.5}>
      <SearchPillField
        testId="saved-items-toolbar-search"
        placeholder={t('mweb.common.searchSavedPods')}
        value={search}
        onChange={onSearch}
        ariaLabel="Search saved pods"
      />
      <FilterSortPills
        filterTestId="saved-items-toolbar-filter"
        sortTestId="saved-items-toolbar-sort"
        filterCount={filterCount}
        filterLabel={t('mweb.savedItems.filterByCategory')}
        sortLabel={t('mweb.savedItems.sortSavedPods')}
        filterExpanded={!!filterAnchor}
        sortExpanded={!!sortAnchor}
        onFilter={(event) => setFilterAnchor(event.currentTarget)}
        onSort={(event) => setSortAnchor(event.currentTarget)}
      />

      <Popover
        open={Boolean(filterAnchor)}
        anchorEl={filterAnchor}
        onClose={() => setFilterAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { ...testIdProps('saved-items-toolbar-filter-popover') } }}
      >
        <Stack spacing={2} sx={{ p: 2, width: 288 }}>
          <Typography sx={{
            fontWeight: 600
          }}>{t('mweb.savedItems.filterByCategory')}</Typography>
          <LevelSelect
            testId="saved-items-toolbar-filter-super"
            label={t('mweb.common.superCategory')}
            value={filters.superId}
            options={superCategories(categories)}
            onChange={setSuper}
          />
          <LevelSelect
            testId="saved-items-toolbar-filter-category"
            label={t('mweb.common.category')}
            value={filters.categoryId}
            options={categoriesUnder(categories, filters.superId)}
            disabled={!filters.superId}
            helper={filters.superId ? undefined : 'Select a super category first'}
            onChange={setCategory}
          />
          <LevelSelect
            testId="saved-items-toolbar-filter-sub"
            label={t('mweb.savedItems.subCategory')}
            value={filters.subId}
            options={subsUnder(categories, filters.categoryId)}
            disabled={!filters.categoryId}
            helper={filters.categoryId ? undefined : 'Select a category first'}
            onChange={setSub}
          />
          <DuncitButton data-testid="saved-items-toolbar-filter-reset" onClick={resetCategory} disabled={!filterCount}>
            Reset
          </DuncitButton>
        </Stack>
      </Popover>

      <Menu
        anchorEl={sortAnchor}
        open={Boolean(sortAnchor)}
        onClose={() => setSortAnchor(null)}
        slotProps={{ paper: { ...testIdProps('saved-items-toolbar-sort-menu') } }}
      >
        {SAVED_SORTS.map((option) => (
          <MenuItem
            key={option.value}
            data-testid={`saved-items-toolbar-sort-${option.value}`}
            selected={filters.sort === option.value}
            onClick={() => {
              onFilters({ ...filters, sort: option.value });
              setSortAnchor(null);
            }}
          >
            {option.label}
          </MenuItem>
        ))}
      </Menu>
    </Stack>
  );
}
