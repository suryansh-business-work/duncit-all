import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDebouncedValue } from '@duncit/ui';
import ExportButtons from '../common/ExportButtons';
import { CATEGORIES, categoryLabel } from '../common/labels';
import { withScreenSearch } from '../common/paged';
import { eventColumns } from './event-columns';
import { CLICKSTREAM_EVENTS_PAGE, type ClickstreamEvent } from './queries';

interface Props {
  filter: ClickstreamFilterInput;
  canExport: boolean;
}

/** Every stored event, newest first, a page at a time — narrowed by category, event, component or screen. */
export default function EventExplorerTab({ filter, canExport }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const [category, setCategory] = useState('');
  const [eventName, setEventName] = useState('');
  const [component, setComponent] = useState('');
  const eventTyped = useDebouncedValue(eventName.trim(), 400);
  const componentTyped = useDebouncedValue(component.trim(), 400);
  const narrowed = useMemo<ClickstreamFilterInput>(
    () => ({
      ...filter,
      ...(category ? { category } : {}),
      ...(eventTyped ? { event_names: [eventTyped] } : {}),
      ...(componentTyped ? { component_id: componentTyped } : {}),
    }),
    [filter, category, eventTyped, componentTyped]
  );
  const columns = useMemo(() => eventColumns(t, formatDateTime), [t, formatDateTime]);
  const fetchRows = useApolloTableFetch<ClickstreamEvent>(
    client,
    CLICKSTREAM_EVENTS_PAGE,
    'queryClickstreamEvents',
    { buildVariables: withScreenSearch(narrowed) },
    [narrowed]
  );
  return (
    <Stack spacing={2} data-testid="clickstream-events">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        <TextField
          select
          size="small"
          label={t('analytics.clickstream.col.category')}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          sx={{ minWidth: 180 }}
          slotProps={{ htmlInput: { 'data-testid': 'clickstream-events-category' } }}
        >
          <MenuItem value="">{t('analytics.clickstream.filter.allCategories')}</MenuItem>
          {CATEGORIES.map((key) => (
            <MenuItem key={key} value={key}>
              {categoryLabel(key, t)}
            </MenuItem>
          ))}
        </TextField>
        <TextField size="small" label={t('analytics.clickstream.col.event')} value={eventName} onChange={(event) => setEventName(event.target.value)} />
        <TextField size="small" label={t('analytics.clickstream.col.component')} value={component} onChange={(event) => setComponent(event.target.value)} />
      </Stack>
      <DuncitTable
        tableId="clickstream-events"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={(row) => row.id}
        searchPlaceholder={t('analytics.clickstream.filter.screenSearch')}
        emptyText={t('analytics.clickstream.state.empty')}
        ariaLabel={t('analytics.clickstream.activity.tabEvents')}
        toolbarActions={canExport ? <ExportButtons filter={narrowed} /> : undefined}
      />
    </Stack>
  );
}
