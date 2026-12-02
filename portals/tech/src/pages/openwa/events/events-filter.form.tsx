import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import DateTimeField from '../components/DateTimeField';
import FilterCard, { FILTER_CELL } from '../components/FilterCard';
import type { AccountView } from '../queries';
import { accountOptions } from '../shared';
import { ANY, EVENTS_FILTER_DEFAULTS, makeEventsFilterSchema, type EventsFilterValues } from './events-filter.types';

interface Props {
  accounts: readonly AccountView[];
  onApply: (values: EventsFilterValues) => void;
}

/** Which gateway events to list: by name or family, account, chat, message and time. */
export default function EventsFilterForm({ accounts, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeEventsFilterSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<EventsFilterValues>({ resolver: zodResolver(schema), defaultValues: EVENTS_FILTER_DEFAULTS });
  const choices = useMemo(() => accountOptions(accounts, ANY, t('openwa.filters.anyAccount'), t), [accounts, t]);
  const clear = () => {
    reset(EVENTS_FILTER_DEFAULTS);
    onApply(EVENTS_FILTER_DEFAULTS);
  };
  return (
    <FilterCard label={t('openwa.events.filters')} onSubmit={handleSubmit(onApply)} onClear={clear}>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="event" size="small" label={t('openwa.events.event')} hint={t('openwa.events.eventHint')} /></Grid>
      <Grid size={FILTER_CELL}><RhfSelect control={control} name="account_id" size="small" label={t('openwa.filters.account')} options={choices} /></Grid>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="chat_id" size="small" label={t('openwa.filters.chat')} /></Grid>
      <Grid size={FILTER_CELL}><RhfTextField control={control} name="message_id" size="small" label={t('openwa.events.messageId')} /></Grid>
      <Grid size={FILTER_CELL}><DateTimeField control={control} name="since" label={t('openwa.filters.since')} /></Grid>
      <Grid size={FILTER_CELL}><DateTimeField control={control} name="until" label={t('openwa.filters.until')} /></Grid>
    </FilterCard>
  );
}
