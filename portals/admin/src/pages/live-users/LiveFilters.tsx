import { Box, MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { LiveUsersLocationOption } from './documents';
import { LIVE_PLATFORMS, LIVE_RANGES, placeChoices, type LiveFilterKey, type LiveFilterState } from './liveFilter';
import { PLATFORM_LABEL, RANGE_LABEL } from './labels';

interface Props {
  filter: LiveFilterState;
  options: readonly LiveUsersLocationOption[];
  onChange: (key: LiveFilterKey, value: string | null) => void;
}

/** The empty choice reads "All"; its value is '' because a select cannot hold null. */
const ALL = '';

interface Choice {
  value: string;
  label: string;
}

function FilterSelect({
  id,
  label,
  value,
  choices,
  onChange,
}: Readonly<{ id: string; label: string; value: string | null; choices: Choice[]; onChange: (value: string | null) => void }>) {
  const { t } = useTranslation();
  return (
    <TextField
      select
      size="small"
      fullWidth
      label={label}
      value={value ?? ALL}
      onChange={(event) => onChange(event.target.value === ALL ? null : event.target.value)}
      slotProps={{ htmlInput: { 'data-testid': `live-filter-${id}` } }}
    >
      <MenuItem value={ALL}>{t('admin.liveUsers.filters.all')}</MenuItem>
      {choices.map((choice) => (
        <MenuItem key={choice.value} value={choice.value}>
          {choice.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** Country, State, City (each narrowing the next), Platform and Time range. */
export default function LiveFilters({ filter, options, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { countries, states, cities } = placeChoices(options, filter);
  const asChoices = (values: string[]) => values.map((value) => ({ value, label: value }));

  return (
    <Box
      role="group"
      aria-label={t('admin.liveUsers.filters.label')}
      sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, minmax(0, 1fr))' } }}
      data-testid="live-filters"
    >
      <FilterSelect id="country" label={t('admin.liveUsers.filters.country')} value={filter.country} choices={asChoices(countries)} onChange={(value) => onChange('country', value)} />
      <FilterSelect id="state" label={t('admin.liveUsers.filters.state')} value={filter.state} choices={asChoices(states)} onChange={(value) => onChange('state', value)} />
      <FilterSelect
        id="city"
        label={t('admin.liveUsers.filters.city')}
        value={filter.location_id}
        choices={cities.map((city) => ({ value: city.location_id, label: city.city }))}
        onChange={(value) => onChange('location_id', value)}
      />
      <FilterSelect
        id="platform"
        label={t('admin.liveUsers.filters.platform')}
        value={filter.platform}
        choices={LIVE_PLATFORMS.map((platform) => ({ value: platform, label: t(PLATFORM_LABEL[platform]) }))}
        onChange={(value) => onChange('platform', value)}
      />
      <TextField
        select
        size="small"
        fullWidth
        label={t('admin.liveUsers.filters.range')}
        value={filter.range}
        onChange={(event) => onChange('range', event.target.value)}
        slotProps={{ htmlInput: { 'data-testid': 'live-filter-range' } }}
      >
        {LIVE_RANGES.map((range) => (
          <MenuItem key={range} value={range}>
            {t(RANGE_LABEL[range])}
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );
}
