import { InputAdornment, MenuItem, Stack, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PUBLISH_STATUS_LABEL } from '../../copy';
import { QUALITY_FILTERS, QUALITY_FILTER_LABEL, STATUS_FILTERS, isNarrowed, type PlannerFilters } from './filters';

interface Props {
  filters: PlannerFilters;
  /** The labels that can be picked. */
  labels: readonly string[];
  onChange: (change: Partial<PlannerFilters>) => void;
  onClear: () => void;
}

interface PickProps {
  label: string;
  any: string;
  value: string | null;
  options: readonly { value: string; label: string }[];
  onPick: (value: string | null) => void;
}

/** One filter: any, or one of its options. */
function Pick({ label, any, value, options, onPick }: Readonly<PickProps>) {
  return (
    <TextField select size="small" label={label} value={value ?? ''} onChange={(event) => onPick(event.target.value || null)} sx={{ minWidth: 160 }}>
      <MenuItem value="">{any}</MenuItem>
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** Search, status, label and quality over the calendar and its lists. A label in the address that is no longer kept still shows as picked. */
export default function PlannerFilterBar({ filters, labels, onChange, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  const shownLabels = filters.label && !labels.includes(filters.label) ? [filters.label, ...labels] : labels;
  return (
    <Stack direction="row" spacing={1} useFlexGap role="group" aria-label={t('marketing.planner.filters')} sx={{ flexWrap: 'wrap', alignItems: 'center' }} data-testid="planner-filters">
      <TextField
        size="small"
        type="search"
        label={t('marketing.planner.search')}
        value={filters.search}
        onChange={(event) => onChange({ search: event.target.value })}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
        sx={{ minWidth: 200 }}
      />
      <Pick
        label={t('marketing.planner.filterStatus')}
        any={t('marketing.planner.anyStatus')}
        value={filters.status}
        options={STATUS_FILTERS.map((status) => ({ value: status, label: t(PUBLISH_STATUS_LABEL[status]) }))}
        onPick={(value) => onChange({ status: value as PlannerFilters['status'] })}
      />
      <Pick
        label={t('marketing.planner.filterLabel')}
        any={t('marketing.planner.anyLabel')}
        value={filters.label}
        options={shownLabels.map((label) => ({ value: label, label }))}
        onPick={(value) => onChange({ label: value })}
      />
      <Pick
        label={t('marketing.planner.filterQuality')}
        any={t('marketing.planner.anyQuality')}
        value={filters.quality}
        options={QUALITY_FILTERS.map((quality) => ({ value: quality, label: t(QUALITY_FILTER_LABEL[quality]) }))}
        onPick={(value) => onChange({ quality: value as PlannerFilters['quality'] })}
      />
      {isNarrowed(filters) && (
        <DuncitButton size="small" onClick={onClear} data-testid="planner-clear-filters">
          {t('marketing.planner.clearFilters')}
        </DuncitButton>
      )}
    </Stack>
  );
}
