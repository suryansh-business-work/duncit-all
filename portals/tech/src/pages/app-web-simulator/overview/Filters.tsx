import { MenuItem, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorEnvironment } from '@duncit/gql-types';
import { ENVIRONMENT_KEY, optionsOf } from '../shared/labels';
import type { LaunchApplication } from '../launch/queries';
import { DAYS_KEY } from './labels';

export interface OverviewFilters {
  days: string;
  /** Empty for every environment. */
  environment: SimulatorEnvironment | '';
  /** Empty for every application. */
  application_key: string;
}

interface Props {
  filters: OverviewFilters;
  applications: readonly LaunchApplication[];
  onChange: (filters: OverviewFilters) => void;
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onPick: (value: string) => void;
}

function FilterSelect({ label, value, options, onPick }: Readonly<FilterSelectProps>) {
  return (
    <TextField select size="small" label={label} value={value} onChange={(event) => onPick(event.target.value)} sx={{ minWidth: 170 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** One application can be registered in several environments; its key is the same in each. */
function applicationOptions(applications: readonly LaunchApplication[], environment: string): { value: string; label: string }[] {
  const shown = applications.filter((application) => environment === '' || application.environment === environment);
  return [...new Map(shown.map(({ key, name }) => [key, { value: key, label: name }])).values()];
}

/** The range and the place the figures are about. */
export default function Filters({ filters, applications, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const everywhere = [{ value: '', label: t('simulator.overview.everyEnvironment') }, ...optionsOf(ENVIRONMENT_KEY, t)];
  const everything = [{ value: '', label: t('simulator.overview.everyApplication') }, ...applicationOptions(applications, filters.environment)];
  return (
    <Stack direction="row" spacing={1.5} useFlexGap role="group" aria-label={t('simulator.overview.filters')} sx={{ flexWrap: 'wrap' }}>
      <FilterSelect label={t('simulator.overview.range')} value={filters.days} options={optionsOf(DAYS_KEY, t)} onPick={(days) => onChange({ ...filters, days })} />
      <FilterSelect
        label={t('simulator.session.environment')}
        value={filters.environment}
        options={everywhere}
        onPick={(environment) => onChange({ ...filters, environment: environment as OverviewFilters['environment'], application_key: '' })}
      />
      <FilterSelect label={t('simulator.session.application')} value={filters.application_key} options={everything} onPick={(application_key) => onChange({ ...filters, application_key })} />
    </Stack>
  );
}
