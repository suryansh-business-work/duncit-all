import { useEffect, useState } from 'react';
import { InputBase, Stack } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { useTranslation } from '@duncit/app-settings';
import { useDebouncedValue } from '@duncit/ui';
import { GIG_FILTER_SETTLE_MS, settledGigFilter, type GigCategory, type GigJobFilter } from '@duncit/utils';
import GigCategoryStrip from './GigCategoryStrip';
import GigCityPill from './GigCityPill';
import type { GigCity } from './useGigCities';

interface Props {
  categories: readonly GigCategory[];
  cities: readonly GigCity[];
  value: GigJobFilter;
  onChange: (next: GigJobFilter) => void;
}

/**
 * One search bar with the city inside it, then the categories. The search
 * settles before it queries; the city is a pick from the admin Location list
 * (the viewer's selected city until they change it), so "Lu" can no longer
 * miss Lucknow.
 */
export default function GigFilters({ categories, cities, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(value.search ?? '');
  const settled = useDebouncedValue(search, GIG_FILTER_SETTLE_MS);

  useEffect(() => {
    const next = settledGigFilter(value, settled);
    if (next) onChange(next);
  }, [settled, value, onChange]);

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: 'center',
          minHeight: 52,
          pl: 2,
          pr: 0.75,
          borderRadius: 999,
          bgcolor: 'background.paper',
          '&:focus-within': { outline: 2, outlineStyle: 'solid', outlineColor: 'primary.main' },
        }}
      >
        <SearchRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
        <InputBase
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('gigJobs.board.search')}
          slotProps={{ input: { 'aria-label': t('gigJobs.board.search') } }}
          sx={{ flex: 1, minWidth: 0 }}
        />
        <GigCityPill
          cities={cities}
          value={value.location_id}
          onChange={(locationId) => onChange({ ...value, location_id: locationId })}
        />
      </Stack>
      <GigCategoryStrip
        categories={categories}
        value={value.category_id ?? ''}
        onChange={(categoryId) => onChange({ ...value, category_id: categoryId || null })}
      />
    </Stack>
  );
}
