import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamRegisteredEvent } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '../common/format';
import { CATEGORIES, categoryLabel } from '../common/labels';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_EVENT_REGISTRY } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamRegisteredEvent) => `${row.name} ${row.feature} ${row.description}`;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamRegisteredEvent>> => [
  { field: 'name', headerName: t('analytics.clickstream.col.event'), type: 'text', width: 200 },
  { field: 'category', headerName: t('analytics.clickstream.col.category'), type: 'text', width: 140, cellRenderer: (row) => categoryLabel(row.category, t) },
  { field: 'feature', headerName: t('analytics.clickstream.registry.feature'), type: 'text', width: 170 },
  { field: 'priority', headerName: t('analytics.clickstream.registry.priority'), type: 'text', width: 120 },
  { field: 'data_class', headerName: t('analytics.clickstream.registry.dataClass'), type: 'text', width: 130 },
  { field: 'description', headerName: t('analytics.clickstream.data.description'), type: 'text', flex: 1, minWidth: 240 },
];

/** Event Registry: every standard event the apps may send, the switch it needs, its priority and retention class. */
export default function RegistryTab() {
  const { t } = useTranslation();
  const [category, setCategory] = useState('');
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_EVENT_REGISTRY, { variables: { category: category || null } });
  const events = data?.getClickstreamEventRegistry;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <Stack spacing={2} data-testid="clickstream-registry">
      <TextField select size="small" label={t('analytics.clickstream.col.category')} value={category} onChange={(event) => setCategory(event.target.value)} sx={{ maxWidth: 240 }}>
        <MenuItem value="">{t('analytics.clickstream.filter.allCategories')}</MenuItem>
        {CATEGORIES.map((key) => (
          <MenuItem key={key} value={key}>
            {categoryLabel(key, t)}
          </MenuItem>
        ))}
      </TextField>
      <QueryState loading={loading && !events} error={error} onRetry={() => run(refetch(), 'RegistryTab')} testId="clickstream-registry-list">
        <RowsTable tableId="clickstream-registry" rows={events ?? []} columns={cols} getRowId={(row) => row.name} searchOf={searchOf} ariaLabel={t('analytics.clickstream.configuration.tabRegistry')} />
      </QueryState>
    </Stack>
  );
}
