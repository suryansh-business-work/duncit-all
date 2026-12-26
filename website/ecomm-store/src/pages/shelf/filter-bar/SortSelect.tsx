import { MenuItem, Select } from '@mui/material';

import type { StoreSort } from '../../../graphql/catalog';
import { useStoreT } from '../../../i18n';
import { SORTS } from '../useShelfFilters';
import { filterChipSx } from './chipSx';

const SORT_KEYS: Record<StoreSort, string> = {
  RELEVANCE: 'ecommStore.sort.relevance',
  NEWEST: 'ecommStore.sort.newest',
  BESTSELLING: 'ecommStore.sort.bestselling',
  PRICE_ASC: 'ecommStore.sort.priceAsc',
  PRICE_DESC: 'ecommStore.sort.priceDesc',
  DISCOUNT: 'ecommStore.sort.discount',
  RATING: 'ecommStore.sort.rating',
};

/** The shelf's order, as one more chip at the row's end. */
export function SortSelect({ value, onChange }: Readonly<{ value: StoreSort; onChange: (sort: StoreSort) => void }>) {
  const { t } = useStoreT();
  return (
    <Select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ input: { 'aria-label': t('ecommStore.sort.label') } }}
      sx={{ ...filterChipSx(false), minHeight: 44, px: 0, border: 0, borderRadius: '22px', '& .MuiSelect-select': { py: 0, pl: '18px' } }}
    >
      {SORTS.map((option) => (
        <MenuItem key={option} value={option}>
          {t(SORT_KEYS[option])}
        </MenuItem>
      ))}
    </Select>
  );
}
