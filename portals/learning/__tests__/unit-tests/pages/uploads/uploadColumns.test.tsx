import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useTranslation } from '@duncit/shell';
import { uploadColumns } from '../../../../src/pages/uploads/uploadColumns';
import { FakeUploadsTable, videoRow } from '../../helpers/uploadsKit';

const fakeRows = (rows: ReturnType<typeof videoRow>[]) => async () => ({ rows, total: rows.length });
const useT = () => renderHook(() => useTranslation()).result.current.t;

function mount(rows: ReturnType<typeof videoRow>[]) {
  const handlers = { onEdit: vi.fn(), onDelete: vi.fn(), onOpen: vi.fn(), onToggle: vi.fn(), onDownload: vi.fn() };
  const columns = uploadColumns(useT(), handlers, (iso) => `at:${iso}`);
  render(<FakeUploadsTable columns={columns} fetchRows={fakeRows(rows)} getRowId={(row) => row.id} />);
  return { handlers, columns };
}

const cell = (id: string, field: string) => screen.getByTestId(`row-${id}`).querySelector(`[data-field="${field}"]`) as HTMLElement;

describe('the video table columns', () => {
  it('lets the server sort by length, size, views, likes, comments, title and last change, and nothing else', async () => {
    const { columns } = mount([videoRow('a')]);
    await screen.findByTestId('row-a');
    const sortable = columns.filter((column) => column.sortable === true).map((column) => column.field);
    expect(sortable).toEqual(['title', 'duration_sec', 'size_bytes', 'view_count', 'like_count', 'comment_count', 'updated_at']);
    expect(columns.some((column) => column.filterable === true)).toBe(false);
  });

  it('heads the reach columns Views, Likes and Comments', async () => {
    mount([videoRow('a')]);
    await screen.findByTestId('row-a');
    const header = screen.getByRole('table').querySelector('thead') as HTMLElement;
    for (const name of ['Views', 'Likes', 'Comments']) {
      expect(within(header).getByText(name)).toHaveAttribute('data-sortable', 'true');
    }
  });

  it('shows a row\'s words, length, size, reach and last change', async () => {
    mount([videoRow('a', { view_count: 1200, like_count: 7, comment_count: 2, completions: 3 })]);
    await screen.findByTestId('row-a');
    expect(cell('a', 'title')).toHaveTextContent('Video a');
    expect(cell('a', 'portal')).toHaveTextContent('CRM');
    expect(cell('a', 'playlist')).toHaveTextContent('Basics');
    expect(cell('a', 'language')).toHaveTextContent('English');
    expect(cell('a', 'pair_key')).toHaveTextContent('CRM-a');
    expect(cell('a', 'status')).toHaveTextContent('Draft');
    expect(cell('a', 'duration_sec')).toHaveTextContent('2:05');
    expect(cell('a', 'size_bytes')).toHaveTextContent('5 MB');
    expect(cell('a', 'view_count')).toHaveTextContent('1,200');
    expect(cell('a', 'like_count')).toHaveTextContent('7');
    expect(cell('a', 'comment_count')).toHaveTextContent('2');
    expect(cell('a', 'completions')).toHaveTextContent('3');
    expect(cell('a', 'updated_at')).toHaveTextContent('at:2026-12-23T10:00:00.000Z');
  });

  it('shows Hindi and Published for a published Hindi recording', async () => {
    mount([videoRow('h', { language: 'hi', status: 'PUBLISHED' })]);
    await screen.findByTestId('row-h');
    expect(cell('h', 'language')).toHaveTextContent('Hindi');
    expect(cell('h', 'status')).toHaveTextContent('Published');
  });

  it('shows a dash for what a video does not have', async () => {
    mount([videoRow('n', { portal: null, playlist: null, pair_key: null, size_bytes: null })]);
    await screen.findByTestId('row-n');
    for (const field of ['portal', 'playlist', 'pair_key']) expect(cell('n', field)).toHaveTextContent('\u2014');
    expect(cell('n', 'size_bytes')).toHaveTextContent('Size not known');
  });

  it('downloads any row, drafts included, from its actions', async () => {
    const row = videoRow('a', { status: 'DRAFT' });
    const { handlers } = mount([row]);
    await screen.findByTestId('row-a');

    fireEvent.click(screen.getByRole('button', { name: 'Download Video a' }));

    expect(handlers.onDownload).toHaveBeenCalledWith(row);
  });

  it('pins the title and the actions only when the screen is wide enough', () => {
    const t = useT();
    const handlers = { onEdit: vi.fn(), onDelete: vi.fn(), onOpen: vi.fn(), onToggle: vi.fn(), onDownload: vi.fn() };
    const pinned = (pin: boolean) => uploadColumns(t, handlers, String, pin).flatMap((column) => (column.pinned ? [`${column.field}:${column.pinned}`] : []));

    expect(pinned(true)).toEqual(['title:left', 'actions:right']);
    expect(pinned(false)).toEqual([]);
  });

  it('puts the row actions beside the video with the video named in each', async () => {
    const row = videoRow('a');
    const { handlers } = mount([row]);
    await screen.findByTestId('row-a');
    fireEvent.click(screen.getByRole('button', { name: 'Edit Video a' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Video a' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Video a' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish Video a' }));
    expect(handlers.onEdit).toHaveBeenCalledWith(row);
    expect(handlers.onDelete).toHaveBeenCalledWith(row);
    expect(handlers.onOpen).toHaveBeenCalledWith(row);
    expect(handlers.onToggle).toHaveBeenCalledWith(row);
  });

  it('offers Unpublish on a published video', async () => {
    const { handlers } = mount([videoRow('p', { status: 'PUBLISHED' })]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Unpublish Video p' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish Video p' }));
    expect(handlers.onToggle).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Publish Video p' })).not.toBeInTheDocument();
  });
});
