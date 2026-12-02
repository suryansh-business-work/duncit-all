import { useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import DetailDrawer from '../components/DetailDrawer';
import JsonBlock from '../components/JsonBlock';
import { OPENWA_ACCOUNTS, type EventRow } from '../queries';
import EventsFilterForm from './events-filter.form';
import { EVENTS_FILTER_DEFAULTS, toEventFilter, type EventsFilterValues } from './events-filter.types';
import EventsTable from './EventsTable';

/** Tech › OpenWA › Events: what the gateway told Duncit, a page at a time, each event's data a click away. */
export default function OpenWaEventsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const accounts = useQuery(OPENWA_ACCOUNTS, { fetchPolicy: 'cache-first' });
  const [filter, setFilter] = useState(() => toEventFilter(EVENTS_FILTER_DEFAULTS));
  const [open, setOpen] = useState<EventRow | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const apply = (values: EventsFilterValues) => setFilter(toEventFilter(values));
  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('openwa.events.title')}
        subtitle={t('openwa.events.subtitle')}
        actions={
          <DuncitButton variant="outlined" onClick={() => refetchRef.current?.()}>
            {t('openwa.refresh')}
          </DuncitButton>
        }
      />
      <EventsFilterForm accounts={accounts.data?.openwaAccounts ?? []} onApply={apply} />
      <EventsTable filter={filter} onOpen={setOpen} refetchRef={refetchRef} />
      <DetailDrawer title={open ? open.event : null} onClose={() => setOpen(null)}>
        {open ? (
          <Stack spacing={1.5}>
            <Typography variant="body2">{t('openwa.events.detail', { vars: { time: formatDateTime(open.occurred_at), deliveries: open.deliveries } })}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-all' }}>
              {t('openwa.events.idempotency', { vars: { key: open.idempotency_key } })}
            </Typography>
            <JsonBlock json={open.data_json} label={t('openwa.events.data')} />
          </Stack>
        ) : null}
      </DetailDrawer>
    </Stack>
  );
}
