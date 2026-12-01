import { useMemo, type MutableRefObject } from 'react';
import { DuncitTable, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import type { Allowance } from '../queries';
import { allowanceColumns, personColumn } from '../shared/columns';
import type { LimitActions } from '../shared/useLimitActions';

interface Props {
  fetchRows: TableFetch<Allowance>;
  refetchRef: MutableRefObject<(() => void) | null>;
  actions: LimitActions;
  /** Opens the person's usage. */
  onOpen: (row: Allowance) => void;
}

const getRowId = (row: Allowance) => row.id;

export default function PeopleTable({ fetchRows, refetchRef, actions, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<Allowance>[]>(() => [personColumn<Allowance>(t, (row) => row), ...allowanceColumns(t, actions)], [actions, t]);
  return (
    <DuncitTable<Allowance>
      ariaLabel={t('ai.limits.people.title')}
      tableId="ai-limit-people"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('ai.limits.people.empty')}
      defaultSort={{ field: 'used_usd', dir: 'desc' }}
      searchPlaceholder={t('ai.limits.people.search')}
      refetchRef={refetchRef}
      onRowClick={onOpen}
    />
  );
}
