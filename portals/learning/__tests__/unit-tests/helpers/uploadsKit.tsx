import { useCallback, useEffect, useState, type MutableRefObject, type RefObject } from 'react';
import type { DuncitColumn, TableFetch } from '@duncit/table';
import type { LearningVideoRow } from '../../../src/pages/uploads/types';

/** A training video as `learningVideosTable` answers it. */
export const videoRow = (id: string, over: Partial<LearningVideoRow> = {}): LearningVideoRow => ({
  id,
  title: `Video ${id}`,
  description: 'About it',
  portal: 'crm',
  playlist: 'Basics',
  language: 'en',
  pair_key: `CRM-${id}`,
  status: 'DRAFT',
  audience: 'STAFF',
  duration_sec: 125,
  size_bytes: 5 * 1024 * 1024,
  video_url: `https://cdn.test/${id}.mp4`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  sort_order: 1,
  chapters: [],
  completions: 3,
  view_count: 1200,
  like_count: 7,
  comment_count: 2,
  created_at: '2026-12-20T10:00:00.000Z',
  updated_at: '2026-12-23T10:00:00.000Z',
  ...over,
});

/** The answer shape of `learningVideosTable`. */
export const videosPage = (rows: readonly unknown[], total = rows.length) => ({
  learningVideosTable: { __typename: 'LearningVideoTablePage', total, rows: rows.map((row) => ({ __typename: 'Tutorial', ...(row as object) })) },
});

interface FakeTableProps {
  columns: readonly DuncitColumn<LearningVideoRow>[];
  fetchRows: TableFetch<LearningVideoRow>;
  getRowId: (row: LearningVideoRow) => string;
  refetchRef?: MutableRefObject<(() => void) | null>;
  selection?: { onChange: (rows: LearningVideoRow[]) => void; clearRef?: RefObject<(() => void) | null> };
  defaultSort?: { field: string; dir: string };
  searchPlaceholder?: string;
  emptyText?: string;
  ariaLabel?: string;
}

const FIRST_PAGE = { search: '', page: 1, pageSize: 10, sortBy: null, sortDir: 'asc', filters: [] } as const;

/**
 * A stand-in for the grid (AG Grid does not lay out in jsdom) that, unlike the
 * shared fake, also hands the screen its reload function and its ticked rows,
 * and prints the sort it was asked to start with.
 */
export function FakeUploadsTable({ columns, fetchRows, getRowId, refetchRef, selection, defaultSort, searchPlaceholder, emptyText, ariaLabel }: Readonly<FakeTableProps>) {
  const [rows, setRows] = useState<LearningVideoRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);

  const load = useCallback(() => {
    fetchRows({ ...FIRST_PAGE, filters: [] }).then(
      (page) => setRows(page.rows),
      (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)),
    );
  }, [fetchRows]);

  useEffect(load, [load]);
  useEffect(() => {
    if (refetchRef) refetchRef.current = load;
  }, [refetchRef, load]);
  useEffect(() => {
    if (selection?.clearRef) (selection.clearRef as MutableRefObject<(() => void) | null>).current = () => setTicked([]);
  }, [selection]);
  const onChange = selection?.onChange;
  useEffect(() => {
    onChange?.((rows ?? []).filter((row) => ticked.includes(getRowId(row))));
  }, [ticked, rows, onChange, getRowId]);

  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p role="status">table loading</p>;
  return (
    <div data-testid="uploads-table" data-sort={defaultSort ? `${defaultSort.field}:${defaultSort.dir}` : ''} data-search={searchPlaceholder}>
      {rows.length === 0 ? (
        <p>{emptyText}</p>
      ) : (
        <table aria-label={ariaLabel}>
          <thead>
            <tr>
              <th>pick</th>
              {columns.map((column) => (
                <th key={column.field} data-sortable={String(column.sortable !== false)}>
                  {column.headerName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={getRowId(row)} data-testid={`row-${getRowId(row)}`}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`pick ${row.title}`}
                    checked={ticked.includes(row.id)}
                    onChange={() => setTicked((current) => (current.includes(row.id) ? current.filter((id) => id !== row.id) : [...current, row.id]))}
                  />
                </td>
                {columns.map((column) => (
                  <td key={column.field} data-field={column.field}>
                    {column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter ? column.valueGetter(row) : (row as unknown as Record<string, unknown>)[column.field])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
