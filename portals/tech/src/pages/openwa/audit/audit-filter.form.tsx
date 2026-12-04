import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import DateTimeField from '../components/DateTimeField';
import FilterCard, { FILTER_CELL } from '../components/FilterCard';
import type { AccountView } from '../queries';
import { accessLabel, accountOptions, stateLabel, viaLabel } from '../shared';
import { ACCESS_LEVELS, ANY, AUDIT_FILTER_DEFAULTS, makeAuditFilterSchema, OUTCOMES, VIAS, type AuditFilterValues } from './audit-filter.types';

interface Props {
  accounts: readonly AccountView[];
  onApply: (values: AuditFilterValues) => void;
}

/** Which audit rows to list: by capability, account, chat, person, outcome, level, channel and time. */
export default function AuditFilterForm({ accounts, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeAuditFilterSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<AuditFilterValues>({ resolver: zodResolver(schema), defaultValues: AUDIT_FILTER_DEFAULTS });
  const anyOption = { value: ANY, label: t('openwa.filters.any') };
  const choices = useMemo(() => accountOptions(accounts, ANY, t('openwa.filters.anyAccount'), t), [accounts, t]);
  const clear = () => {
    reset(AUDIT_FILTER_DEFAULTS);
    onApply(AUDIT_FILTER_DEFAULTS);
  };
  return (
    <FilterCard label={t('openwa.audit.filters')} onSubmit={handleSubmit(onApply)} onClear={clear}>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="op" size="small" label={t('openwa.audit.op')} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="account_id" size="small" label={t('openwa.filters.account')} options={choices} /></Grid>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="chat_id" size="small" label={t('openwa.filters.chat')} /></Grid>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="user_id" size="small" label={t('openwa.audit.userId')} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="outcome" size="small" label={t('openwa.audit.outcome')} options={[anyOption, ...OUTCOMES.map((value) => ({ value, label: stateLabel(value, t) }))]} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="access" size="small" label={t('openwa.audit.access')} options={[anyOption, ...ACCESS_LEVELS.map((value) => ({ value, label: accessLabel(value, t) }))]} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="via" size="small" label={t('openwa.audit.via')} options={[anyOption, ...VIAS.map((value) => ({ value, label: viaLabel(value, t) }))]} /></Grid>
      <Grid size={FILTER_CELL}><DateTimeField control={control} name="since" label={t('openwa.filters.since')} /></Grid>
      <Grid size={FILTER_CELL}><DateTimeField control={control} name="until" label={t('openwa.filters.until')} /></Grid>
    </FilterCard>
  );
}
