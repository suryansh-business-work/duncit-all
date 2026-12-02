import { useMemo } from 'react';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import RuntimeTable, { renderTime } from './RuntimeTable';
import type { RuntimeHealthApp } from './queries';

const getRowId = (row: RuntimeHealthApp) => row.source;
const searchOf = (row: RuntimeHealthApp) => [row.source, row.latestRelease].filter(Boolean).join(' ');
const renderLastSeen = (row: RuntimeHealthApp) => renderTime(row.lastSeenAt);

/** Errors, crashes and warnings per app, portal, website and the server. */
export default function AppsTable({ rows, version }: Readonly<{ rows: RuntimeHealthApp[]; version: string }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<RuntimeHealthApp>[]>(
    () => [
      { field: 'source', headerName: t('tech.runtimeHealth.colApp'), flex: 1, minWidth: 180, type: 'text' },
      { field: 'errors', headerName: t('tech.runtimeHealth.colErrors'), width: 110, type: 'number' },
      { field: 'crashes', headerName: t('tech.runtimeHealth.colCrashes'), width: 110, type: 'number' },
      { field: 'warnings', headerName: t('tech.runtimeHealth.colWarnings'), width: 120, type: 'number' },
      { field: 'latestRelease', headerName: t('tech.runtimeHealth.colVersion'), width: 140, type: 'text' },
      { field: 'lastSeenAt', headerName: t('tech.runtimeHealth.colLastSeen'), width: 180, type: 'date', cellRenderer: renderLastSeen },
    ],
    [t],
  );
  return (
    <RuntimeTable
      tableId="tech-runtime-apps"
      title={t('tech.runtimeHealth.appsTitle')}
      subtitle={t('tech.runtimeHealth.appsSubtitle')}
      emptyText={t('tech.runtimeHealth.appsEmpty')}
      rows={rows}
      columns={columns}
      getRowId={getRowId}
      searchOf={searchOf}
      version={version}
    />
  );
}
