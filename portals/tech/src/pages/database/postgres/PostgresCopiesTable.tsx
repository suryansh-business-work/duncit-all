import { useMemo, type MutableRefObject } from 'react';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, actionsColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { formatBytes } from '../../server/format';
import { nameOf, type PostgresCopy } from './queries';

interface Props {
  fetchRows: TableFetch<PostgresCopy>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onDelete: (row: PostgresCopy) => void;
}

export default function PostgresCopiesTable({ fetchRows, refetchRef, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<PostgresCopy>[]>(
    () => [
      { field: 'name', headerName: t('tech.postgres.colName'), minWidth: 220, type: 'text' },
      { field: 'madeFrom', headerName: t('tech.postgres.colMadeFrom'), flex: 1, minWidth: 300, type: 'text', sortable: false, filterable: false, valueGetter: (row) => row.madeFrom ?? '—' },
      { field: 'size_bytes', headerName: t('tech.postgres.colSize'), width: 120, type: 'number', valueGetter: (row) => formatBytes(row.sizeBytes) },
      actionsColumn<PostgresCopy>({ onDelete, delete: { title: t('tech.postgres.deleteCopy') } }),
    ],
    [t, onDelete],
  );
  return (
    <SectionCard title={t('tech.postgres.copiesTitle')} subtitle={t('tech.postgres.copiesHint')}>
      <DuncitTable<PostgresCopy>
        ariaLabel={t('tech.postgres.copiesTitle')}
        tableId="tech-postgres-copies"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={nameOf}
        emptyText={t('tech.postgres.copiesEmpty')}
        defaultSort={{ field: 'name', dir: 'asc' }}
        searchPlaceholder={t('tech.postgres.copiesSearch')}
        refetchRef={refetchRef}
      />
    </SectionCard>
  );
}
