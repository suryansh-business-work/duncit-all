import { ListControls, type ListControlsState } from '@/components/list-controls';
import { ListToolsButton, type ListSource } from '@/features/list-tools';
import { fileColumns, type WaColumn } from '@/features/wa/useWaTable';

interface Props<Row> {
  /** The portal table's id: what a downloaded file is called. */
  id: string;
  /** What the list shows. */
  label: string;
  columns: readonly WaColumn<Row>[];
  /** The list's own state: its search, sort and filters, what it has read, and how it reads a page. */
  state: Pick<ListSource<Row>, 'fetchPage'> & {
    controls: ListControlsState;
    list: Pick<ListSource<Row>, 'rows' | 'total'>;
  };
  searchPlaceholder: string;
  testID: string;
}

/**
 * A WhatsApp list's search, sort, column filters and download: the portal
 * table's header and toolbar. Its lists are not `<name>Table` queries, so there
 * is no change log, API link or bulk delete, as in the portal.
 */
export function WaListControls<Row>({
  id,
  label,
  columns,
  state,
  searchPlaceholder,
  testID,
}: Readonly<Props<Row>>) {
  const { controls, list, fetchPage } = state;
  const source: ListSource<Row> = {
    id,
    label,
    columns: fileColumns(columns),
    rows: list.rows,
    total: list.total,
    fetchPage,
  };
  return (
    <ListControls
      fields={columns}
      controls={controls}
      searchPlaceholder={searchPlaceholder}
      trailing={<ListToolsButton source={source} testID={`${testID}-tools`} />}
      testID={testID}
    />
  );
}
