import { useMemo, type MutableRefObject } from 'react';
import { Tooltip } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, actionsColumn, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { formatBytes } from '../../server/format';
import { nameOf, type PostgresBackup } from './queries';

interface Props {
  fetchRows: TableFetch<PostgresBackup>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onDownload: (row: PostgresBackup) => void;
  onClone: (row: PostgresBackup) => void;
  onDelete: (row: PostgresBackup) => void;
}

export default function PostgresBackupsTable({ fetchRows, refetchRef, onDownload, onClone, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<PostgresBackup>[]>(() => {
    const madeBy = { SCHEDULED: t('tech.postgres.triggerScheduled'), MANUAL: t('tech.postgres.triggerManual') };
    return [
      dateColumn<PostgresBackup>({ field: 'taken_at', headerName: t('tech.postgres.colTaken'), width: 175, hide: false, getDate: (row) => row.takenAt }),
      { field: 'name', headerName: t('tech.postgres.colFile'), flex: 1, minWidth: 300, type: 'text' },
      {
        field: 'trigger',
        headerName: t('tech.postgres.colTrigger'),
        width: 130,
        type: 'enum',
        options: [
          { value: 'SCHEDULED', label: madeBy.SCHEDULED },
          { value: 'MANUAL', label: madeBy.MANUAL },
        ],
        valueGetter: (row) => madeBy[row.trigger],
      },
      { field: 'size_bytes', headerName: t('tech.postgres.colSize'), width: 120, type: 'number', valueGetter: (row) => formatBytes(row.sizeBytes) },
      actionsColumn<PostgresBackup>({
        width: 150,
        renderExtra: (row) => (
          <>
            <Tooltip title={t('tech.postgres.download')}>
              <DuncitIconButton size="small" aria-label={t('tech.postgres.download')} onClick={() => onDownload(row)}>
                <DownloadIcon fontSize="small" />
              </DuncitIconButton>
            </Tooltip>
            <Tooltip title={t('tech.postgres.copyFromBackup')}>
              <DuncitIconButton size="small" aria-label={t('tech.postgres.copyFromBackup')} onClick={() => onClone(row)}>
                <ContentCopyIcon fontSize="small" />
              </DuncitIconButton>
            </Tooltip>
          </>
        ),
        onDelete,
        delete: { title: t('tech.postgres.deleteBackup') },
      }),
    ];
  }, [t, onDownload, onClone, onDelete]);

  return (
    <SectionCard title={t('tech.postgres.backupsTitle')} subtitle={t('tech.postgres.backupsHint')}>
      <DuncitTable<PostgresBackup>
        ariaLabel={t('tech.postgres.backupsTitle')}
        tableId="tech-postgres-backups"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={nameOf}
        emptyText={t('tech.postgres.backupsEmpty')}
        defaultSort={{ field: 'taken_at', dir: 'desc' }}
        searchPlaceholder={t('tech.postgres.backupsSearch')}
        refetchRef={refetchRef}
      />
    </SectionCard>
  );
}
