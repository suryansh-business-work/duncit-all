import { csvText, fetchEveryRow, rowsToJson } from '@duncit/utils';

import { shareTextFile } from '@/services/files';

/** One column of a list's file, as the portal's table names and reads it. */
export interface ListColumn<Row> {
  header: string;
  value: (row: Row) => unknown;
}

/** The `<name>Table` server query behind a list, with the variables of the view on screen. */
export interface ListTable {
  name: string;
  variables: Record<string, unknown>;
}

/** A list as the tools see it: the rows on screen, every match, and the server table behind them. */
export interface ListSource<Row> {
  /** The portal table's id: the name of a downloaded file. */
  id: string;
  /** What the list shows, for the change log's title and the background task. */
  label: string;
  columns: readonly ListColumn<Row>[];
  /** The rows read so far. */
  rows: readonly Row[];
  /** How many rows match the view. */
  total: number;
  fetchPage: (page: number, pageSize: number) => Promise<{ rows: readonly Row[] }>;
  /** Left out when the list is not a server table: no change log, link or bulk delete then. */
  table?: ListTable;
}

/** `loaded` is the phone's "current page": the rows read so far. */
export type DownloadScope = 'loaded' | 'all';
export type DownloadFormat = 'csv' | 'json';

const MIME: Record<DownloadFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
};

function fileText<Row>(
  source: ListSource<Row>,
  rows: readonly Row[],
  format: DownloadFormat,
): string {
  if (format === 'json') return rowsToJson(rows);
  return csvText(
    source.columns.map((column) => column.header),
    rows.map((row) => source.columns.map((column) => column.value(row))),
  );
}

/**
 * Hand the rows over as a file. False when the phone cannot share one; a read
 * that fails throws, so the caller says the download could not be prepared.
 */
export async function downloadList<Row>(
  source: ListSource<Row>,
  scope: DownloadScope,
  format: DownloadFormat,
): Promise<boolean> {
  const rows = scope === 'all' ? await fetchEveryRow(source.fetchPage, source.total) : source.rows;
  const name = `${source.id}-${scope === 'all' ? 'all' : 'loaded'}.${format}`;
  return shareTextFile(fileText(source, rows, format), name, MIME[format]);
}
