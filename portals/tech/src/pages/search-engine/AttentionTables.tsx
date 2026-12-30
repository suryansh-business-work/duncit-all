import { useMemo } from 'react';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import RuntimeTable, { renderTime } from '../runtime-health/RuntimeTable';
import type { SearchEngineCount, SearchEngineFailure, SearchEngineOverview, SearchEngineSlowSearch } from './queries';

const nameOf = (row: SearchEngineCount) => row.name;
const entityOf = (row: { entity: string }) => row.entity;
const slowId = (row: SearchEngineSlowSearch) => `${row.at} ${row.entity} ${row.ms}`;
const renderAt = (row: SearchEngineSlowSearch) => renderTime(row.at);

/** What needs a person: refused records, slow searches, empty answers and fields nobody indexed. */
export default function AttentionTables({ overview, version }: Readonly<{ overview: SearchEngineOverview; version: string }>) {
  const { t } = useTranslation();
  const counts = useMemo<DuncitColumn<SearchEngineCount>[]>(
    () => [
      { field: 'name', headerName: t('tech.searchEngine.colRecord'), flex: 1, minWidth: 220, type: 'text' },
      { field: 'count', headerName: t('tech.searchEngine.colTimes'), width: 130, type: 'number' },
    ],
    [t],
  );
  const failures = useMemo<DuncitColumn<SearchEngineFailure>[]>(
    () => [
      { field: 'entity', headerName: t('tech.searchEngine.colRecord'), width: 200, type: 'text' },
      { field: 'records', headerName: t('tech.searchEngine.colRefused'), width: 130, type: 'number' },
      { field: 'gave_up', headerName: t('tech.searchEngine.colGaveUp'), width: 160, type: 'number' },
      { field: 'last_error', headerName: t('tech.searchEngine.colLastError'), flex: 1, minWidth: 260, type: 'text' },
    ],
    [t],
  );
  const slow = useMemo<DuncitColumn<SearchEngineSlowSearch>[]>(
    () => [
      { field: 'entity', headerName: t('tech.searchEngine.colRecord'), flex: 1, minWidth: 200, type: 'text' },
      { field: 'ms', headerName: t('tech.searchEngine.colMs'), width: 150, type: 'number' },
      { field: 'at', headerName: t('tech.searchEngine.colWhen'), width: 180, type: 'date', cellRenderer: renderAt },
    ],
    [t],
  );
  return (
    <>
      <RuntimeTable
        tableId="tech-search-failures"
        title={t('tech.searchEngine.failuresTitle')}
        subtitle={t('tech.searchEngine.failuresSubtitle')}
        emptyText={t('tech.searchEngine.failuresEmpty')}
        rows={overview.failures}
        columns={failures}
        getRowId={entityOf}
        searchOf={entityOf}
        version={version}
      />
      <RuntimeTable
        tableId="tech-search-slow"
        title={t('tech.searchEngine.slowTitle')}
        subtitle={t('tech.searchEngine.slowSubtitle')}
        emptyText={t('tech.searchEngine.slowEmpty')}
        rows={overview.metrics.slow}
        columns={slow}
        getRowId={slowId}
        searchOf={entityOf}
        version={version}
      />
      <RuntimeTable
        tableId="tech-search-empty"
        title={t('tech.searchEngine.zeroTitle')}
        subtitle={t('tech.searchEngine.zeroSubtitle')}
        emptyText={t('tech.searchEngine.zeroEmpty')}
        rows={overview.metrics.zero_results}
        columns={counts}
        getRowId={nameOf}
        searchOf={nameOf}
        version={version}
      />
      <RuntimeTable
        tableId="tech-search-not-indexed"
        title={t('tech.searchEngine.notIndexedTitle')}
        subtitle={t('tech.searchEngine.notIndexedSubtitle')}
        emptyText={t('tech.searchEngine.notIndexedEmpty')}
        rows={overview.metrics.not_indexed}
        columns={counts}
        getRowId={nameOf}
        searchOf={nameOf}
        version={version}
      />
    </>
  );
}
