import { useMemo } from 'react';
import { Typography } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import RuntimeTable, { renderTime } from './RuntimeTable';
import type { RuntimeHealthRoute } from './queries';

const getRowId = (row: RuntimeHealthRoute) => `${row.source} ${row.page}`;
const searchOf = (row: RuntimeHealthRoute) => [row.source, row.page, row.lastMessage].filter(Boolean).join(' ');
const renderLastSeen = (row: RuntimeHealthRoute) => renderTime(row.lastSeenAt);
const renderMessage = (row: RuntimeHealthRoute) => (
  <Typography variant="body2" noWrap title={row.lastMessage ?? ''}>
    {row.lastMessage ?? ''}
  </Typography>
);

interface Props {
  rows: RuntimeHealthRoute[];
  version: string;
  onOpen: (row: RuntimeHealthRoute) => void;
}

/** The pages that logged the most errors; a row opens the errors behind it. */
export default function RoutesTable({ rows, version, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<RuntimeHealthRoute>[]>(
    () => [
      { field: 'source', headerName: t('tech.runtimeHealth.colApp'), width: 170, type: 'text' },
      { field: 'page', headerName: t('tech.runtimeHealth.colPage'), width: 220, type: 'text' },
      { field: 'errors', headerName: t('tech.runtimeHealth.colErrors'), width: 110, type: 'number' },
      { field: 'lastMessage', headerName: t('tech.runtimeHealth.colLastError'), flex: 1, minWidth: 240, type: 'text', cellRenderer: renderMessage },
      { field: 'lastSeenAt', headerName: t('tech.runtimeHealth.colLastSeen'), width: 180, type: 'date', cellRenderer: renderLastSeen },
    ],
    [t],
  );
  return (
    <RuntimeTable
      tableId="tech-runtime-routes"
      title={t('tech.runtimeHealth.routesTitle')}
      subtitle={t('tech.runtimeHealth.routesSubtitle')}
      emptyText={t('tech.runtimeHealth.routesEmpty')}
      rows={rows}
      columns={columns}
      getRowId={getRowId}
      searchOf={searchOf}
      version={version}
      onRowClick={onOpen}
    />
  );
}
