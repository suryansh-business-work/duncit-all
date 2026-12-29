import { useMemo, type MutableRefObject } from 'react';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, type DuncitColumn, type TableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { formatBytes } from '../../server/format';
import { nameOf, type PostgresTableSize } from './queries';

interface Props {
  fetchRows: TableFetch<PostgresTableSize>;
  refetchRef: MutableRefObject<(() => void) | null>;
}

export default function PostgresSizesTable({ fetchRows, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<PostgresTableSize>[]>(
    () => [
      { field: 'name', headerName: t('tech.postgres.colTable'), flex: 1, minWidth: 260, type: 'text' },
      { field: 'records', headerName: t('tech.postgres.colRecords'), width: 150, type: 'number', valueGetter: (row) => row.records.toLocaleString() },
      { field: 'size_bytes', headerName: t('tech.postgres.colSize'), width: 130, type: 'number', valueGetter: (row) => formatBytes(row.sizeBytes) },
    ],
    [t],
  );
  return (
    <SectionCard title={t('tech.postgres.sizesTitle')} subtitle={t('tech.postgres.sizesHint')}>
      <DuncitTable<PostgresTableSize>
        ariaLabel={t('tech.postgres.sizesTitle')}
        tableId="tech-postgres-sizes"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={nameOf}
        emptyText={t('tech.postgres.sizesEmpty')}
        defaultSort={{ field: 'size_bytes', dir: 'desc' }}
        searchPlaceholder={t('tech.postgres.sizesSearch')}
        refetchRef={refetchRef}
      />
    </SectionCard>
  );
}
