import { useMemo } from 'react';
import { Chip, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { formatBytes } from '@duncit/utils';
import RuntimeTable, { renderTime } from '../runtime-health/RuntimeTable';
import type { SearchEngineIndex } from './queries';

const entityOf = (row: SearchEngineIndex) => row.entity;
const sizeOf = (row: SearchEngineIndex) => formatBytes(row.size_bytes);
const renderBuilt = (row: SearchEngineIndex) => renderTime(row.built_at);
const renderChecked = (row: SearchEngineIndex) => renderTime(row.checked_at);

type Translate = ReturnType<typeof useTranslation>['t'];

const CHIPS = {
  FAILED: { key: 'tech.searchEngine.stateFailed', color: 'error' },
  BUILDING: { key: 'tech.searchEngine.stateBuilding', color: 'info' },
  WAITING: { key: 'tech.searchEngine.stateWaiting', color: 'info' },
  LIVE: { key: 'tech.searchEngine.stateLive', color: 'success' },
  MONGO: { key: 'tech.searchEngine.stateMongo', color: 'default' },
} as const;

/** What a row says about itself, the most urgent first. */
export function stateOf(row: SearchEngineIndex): keyof typeof CHIPS {
  if (row.state !== 'READY') return row.state;
  if (row.waiting) return 'WAITING';
  return row.live ? 'LIVE' : 'MONGO';
}

const renderState = (t: Translate) => (row: SearchEngineIndex) => {
  const chip = CHIPS[stateOf(row)];
  return <Chip size="small" color={chip.color} label={t(chip.key)} title={row.last_error ?? undefined} />;
};

export interface IndexActions {
  busy: boolean;
  onCompare: (entity: string) => void;
  onRebuild: (entity: string) => void;
  onRollBack: (entity: string) => void;
}

const renderActions = (t: Translate, actions: IndexActions) => (row: SearchEngineIndex) => (
  <Stack direction="row" spacing={1}>
    <DuncitButton size="small" disabled={actions.busy || !row.live} onClick={() => actions.onCompare(row.entity)}>
      {t('tech.searchEngine.compare')}
    </DuncitButton>
    <DuncitButton size="small" disabled={actions.busy || row.waiting} onClick={() => actions.onRebuild(row.entity)}>
      {t('tech.searchEngine.rebuild')}
    </DuncitButton>
    <DuncitButton size="small" disabled={actions.busy || row.waiting || !row.can_roll_back} onClick={() => actions.onRollBack(row.entity)}>
      {t('tech.searchEngine.rollBack')}
    </DuncitButton>
  </Stack>
);

interface Props extends IndexActions {
  rows: SearchEngineIndex[];
  version: string;
}

/** One row per record type that can be searched, with what can be done about it. */
export default function IndexesTable({ rows, version, busy, onCompare, onRebuild, onRollBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<SearchEngineIndex>[]>(
    () => [
      { field: 'entity', headerName: t('tech.searchEngine.colRecord'), flex: 1, minWidth: 180, type: 'text' },
      { field: 'state', headerName: t('tech.searchEngine.colState'), width: 150, type: 'text', valueGetter: stateOf, cellRenderer: renderState(t) },
      { field: 'documents', headerName: t('tech.searchEngine.colIndexed'), width: 120, type: 'number' },
      { field: 'stored', headerName: t('tech.searchEngine.colStored'), width: 120, type: 'number' },
      { field: 'size_bytes', headerName: t('tech.searchEngine.colSize'), width: 120, type: 'number', cellRenderer: sizeOf },
      { field: 'built_at', headerName: t('tech.searchEngine.colBuilt'), width: 180, type: 'date', cellRenderer: renderBuilt },
      { field: 'checked_at', headerName: t('tech.searchEngine.colChecked'), width: 180, type: 'date', cellRenderer: renderChecked },
      {
        field: 'actions',
        headerName: t('tech.searchEngine.colActions'),
        width: 280,
        type: 'text',
        sortable: false,
        filterable: false,
        cellRenderer: renderActions(t, { busy, onCompare, onRebuild, onRollBack }),
      },
    ],
    [t, busy, onCompare, onRebuild, onRollBack],
  );
  return (
    <RuntimeTable
      tableId="tech-search-indexes"
      title={t('tech.searchEngine.indexesTitle')}
      subtitle={t('tech.searchEngine.indexesSubtitle')}
      emptyText={t('tech.searchEngine.indexesEmpty')}
      rows={rows}
      columns={columns}
      getRowId={entityOf}
      searchOf={entityOf}
      version={version}
    />
  );
}
