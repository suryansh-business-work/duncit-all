import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import FilterCard, { FILTER_CELL } from '../components/FilterCard';
import { accessLabel, capabilityStatusLabel } from '../shared';
import { ACCESS_LEVELS, ANY, CAPABILITY_STATUSES, COVERAGE_FILTER_DEFAULTS, makeCoverageFilterSchema, type CoverageFilterValues } from './coverage-filter.types';

interface Props {
  areas: readonly string[];
  onApply: (values: CoverageFilterValues) => void;
}

/** Which capabilities to list: by status, access level, area, a search, or only the gaps. */
export default function CoverageFilterForm({ areas, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeCoverageFilterSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<CoverageFilterValues>({ resolver: zodResolver(schema), defaultValues: COVERAGE_FILTER_DEFAULTS });
  const anyOption = { value: ANY, label: t('openwa.filters.any') };
  const clear = () => {
    reset(COVERAGE_FILTER_DEFAULTS);
    onApply(COVERAGE_FILTER_DEFAULTS);
  };
  return (
    <FilterCard label={t('openwa.coverage.filters')} onSubmit={handleSubmit(onApply)} onClear={clear}>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="status" size="small" label={t('openwa.coverage.status')} options={[anyOption, ...CAPABILITY_STATUSES.map((value) => ({ value, label: capabilityStatusLabel(value, t) }))]} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="access" size="small" label={t('openwa.coverage.access')} options={[anyOption, ...ACCESS_LEVELS.map((value) => ({ value, label: accessLabel(value, t) }))]} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="area" size="small" label={t('openwa.coverage.area')} options={[anyOption, ...areas.map((value) => ({ value, label: value }))]} /></Grid>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="search" size="small" label={t('openwa.coverage.search')} hint={t('openwa.coverage.searchHint')} /></Grid>
      <Grid size={FILTER_CELL}><RhfSwitch control={control} name="gaps_only" label={t('openwa.coverage.gapsOnly')} /></Grid>
    </FilterCard>
  );
}
