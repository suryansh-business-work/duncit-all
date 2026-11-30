import type { ComponentProps } from 'react';
import { act } from '@testing-library/react';
import type * as Table from '@duncit/table';

type Grid = {
  onRowClick: ((row: unknown) => void) | null;
  selection: { onChange: (rows: unknown[]) => void } | null;
};

/** The row handlers AG Grid never fires in jsdom, kept from the last table rendered. */
export const grid: Grid = { onRowClick: null, selection: null };

export const clickRow = (row: unknown) => act(() => grid.onRowClick?.(row));
export const tick = (rows: unknown[]) => act(() => grid.selection?.onChange(rows));

/** The real @duncit/table with its DuncitTable's row handlers recorded; for `vi.mock`. */
export function recordGrid(actual: typeof Table): typeof Table {
  const DuncitTable = (props: ComponentProps<typeof actual.DuncitTable>) => {
    grid.onRowClick = props.onRowClick as Grid['onRowClick'];
    grid.selection = props.selection as Grid['selection'];
    return <actual.DuncitTable {...props} />;
  };
  return { ...actual, DuncitTable: DuncitTable as typeof actual.DuncitTable };
}
