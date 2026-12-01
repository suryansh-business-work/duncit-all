import { useMemo } from 'react';

import { useListControls, type ListField, type ListSort } from '@/components/list-controls';
import type { ListColumn } from '@/features/list-tools';

/** A portal table's column: what its list is sorted and filtered by, and what a download holds of a row. */
export type WaColumn<Row> = ListField & { value: (row: Row) => unknown };

/** A list's columns as its download writes them. */
export const fileColumns = <Row>(columns: readonly WaColumn<Row>[]): ListColumn<Row>[] =>
  columns.map(({ label, value }) => ({ header: label, value }));

/**
 * A WhatsApp list's search, column filters and sort, as the two parts of its
 * `WaPageInput`: the set it shows, whatever its order (what "every match" and an
 * export mean), and the order (what a row range is counted in).
 */
export function useWaTable(defaultSort: ListSort | null = null) {
  const controls = useListControls(defaultSort);
  const { search, sort, filters } = controls;
  const set = useMemo(
    () => ({ search: search.trim() || null, filters: [...filters] }),
    [search, filters],
  );
  const order = useMemo(
    () => ({ sort_by: sort?.field ?? null, sort_dir: sort?.dir ?? null }),
    [sort],
  );
  return { controls, set, order };
}
