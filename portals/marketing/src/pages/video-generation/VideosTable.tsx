import { useMemo } from 'react';
import { DuncitTable, actionsColumn, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { PLATFORM_LABEL } from './copy';
import type { VideoProject } from './queries';

interface Props {
  rows: readonly VideoProject[];
  onOpen: (row: VideoProject) => void;
  onDelete: (row: VideoProject) => void;
}

const getRowId = (row: VideoProject) => row.id;
/** A video with no score yet has none, not zero. */
const scoreOf = (row: VideoProject) => row.score?.total ?? '';
const scenesOf = (row: VideoProject) => row.plan?.scenes.length ?? 0;

export default function VideosTable({ rows, onOpen, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<VideoProject>[]>(
    () => [
      { field: 'name', headerName: t('marketing.videoGen.list.colName'), flex: 1, minWidth: 220, type: 'text', valueGetter: (row) => row.name },
      { field: 'platform', headerName: t('marketing.videoGen.list.colPlatform'), width: 170, type: 'text', valueGetter: (row) => t(PLATFORM_LABEL[row.platform]) },
      { field: 'scenes', headerName: t('marketing.videoGen.list.colScenes'), width: 110, type: 'number', valueGetter: scenesOf },
      { field: 'score', headerName: t('marketing.videoGen.list.colScore'), width: 140, type: 'number', valueGetter: scoreOf },
      dateColumn<VideoProject>({ field: 'updated_at', headerName: t('marketing.videoGen.list.colUpdated'), width: 165, hide: false }),
      actionsColumn<VideoProject>({
        width: 110,
        onEdit: onOpen,
        onDelete,
        edit: { title: t('marketing.videoGen.list.open'), ariaLabel: (row) => t('marketing.videoGen.list.actionsFor', { vars: { name: row.name } }) },
      }),
    ],
    [t, onOpen, onDelete]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => `${row.name} ${row.idea} ${row.created_by}`, columns), [rows, columns]);

  return (
    <DuncitTable
      tableId="marketing-video-generation"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      emptyText={t('marketing.videoGen.list.empty')}
      searchPlaceholder={t('marketing.videoGen.list.search')}
      defaultSort={{ field: 'updated_at', dir: 'desc' }}
      ariaLabel={t('marketing.videoGen.title')}
    />
  );
}
