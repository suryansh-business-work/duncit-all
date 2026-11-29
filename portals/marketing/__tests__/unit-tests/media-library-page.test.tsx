import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { __setTableRows } from './table-mock';
import { deleteAssetMock, makeAsset, updateAssetMock } from '../mocks/banners.mock';

/** Every call the page makes to build its table fetch, so a test can read the filter a tab pinned. */
const fetchSpy = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      fetchSpy.calls.push(args);
      return mock.useApolloTableFetch();
    },
  };
});
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_EDITOR'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date) => `fmt:${d.toISOString()}` }),
}));
const dialogsMock = vi.hoisted(() => ({ confirm: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => dialogsMock.confirm,
  notify: dialogsMock.notify,
}));
vi.mock('../../src/pages/activity-page/RunsGuide', () => ({ default: () => null }));
import MediaLibraryPage from '../../src/pages/media-library-page';

const logo = makeAsset();
const sticker = makeAsset({ id: 'a2', name: 'Diwali lamp', kind: 'STICKER', tags: [], source: 'LINK', source_url: 'https://example.com/lamp.png', size_bytes: 3 * 1024 * 1024, created_by_name: '' });

const lastFilters = () => (fetchSpy.calls.at(-1)?.[3] as { extraFilters: unknown[] }).extraFilters;
const openFirstRow = () => fireEvent.click(screen.getByText('rowclick-0'));
const drawer = () => screen.getByTestId('media-drawer');

beforeEach(() => {
  userCtx.roles = ['MARKETING_EDITOR'];
  __setTableRows([logo, sticker]);
  fetchSpy.calls = [];
});

afterEach(() => {
  __setTableRows([]);
  vi.clearAllMocks();
});

describe('Media Library list', () => {
  it('lists every image with its kind, pixels, file size, tags and source', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    const rows = await screen.findAllByTestId('table-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByTestId('cell-kind')).toHaveTextContent('Logo');
    expect(within(rows[0]).getByTestId('cell-width')).toHaveTextContent('512 × 256 px');
    expect(within(rows[0]).getByTestId('cell-size_bytes')).toHaveTextContent('2 KB');
    expect(within(rows[0]).getByTestId('cell-tags')).toHaveTextContent('brand, white');
    expect(within(rows[0]).getByRole('img', { name: 'Image: Duncit logo' })).toHaveAttribute('src', logo.thumbnail_url);
    expect(within(rows[1]).getByTestId('cell-tags')).toHaveTextContent('—');
    expect(within(rows[1]).getByTestId('cell-source')).toHaveTextContent('Public link');
    expect(within(rows[1]).getByTestId('cell-size_bytes')).toHaveTextContent('3.0 MB');
  });

  it('lists every kind on All, and pins the kind of the tab picked', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    expect(lastFilters()).toEqual([]);
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    await waitFor(() => expect(lastFilters()).toEqual([{ field: 'kind', op: 'eq', value: 'STICKER' }]));
    fireEvent.click(screen.getByRole('tab', { name: 'Backgrounds' }));
    await waitFor(() => expect(lastFilters()).toEqual([{ field: 'kind', op: 'eq', value: 'BACKGROUND' }]));
  });

  it('opens on the tab named in the address', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media?selectedtab=photos'] });
    await screen.findAllByTestId('table-row');
    expect(screen.getByRole('tab', { name: 'Photos' })).toHaveAttribute('aria-selected', 'true');
    expect(lastFilters()).toEqual([{ field: 'kind', op: 'eq', value: 'PHOTO' }]);
  });

  it('gives a reader the list and the drawer but nothing that changes an image', async () => {
    userCtx.roles = ['MARKETING_READER'];
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    await screen.findAllByTestId('table-row');
    expect(screen.queryByTestId('media-add')).not.toBeInTheDocument();
    openFirstRow();
    expect(within(drawer()).getByRole('heading', { name: 'Duncit logo' })).toBeInTheDocument();
    expect(screen.queryByTestId('media-edit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('media-delete')).not.toBeInTheDocument();
  });

  it('shows an empty library as such', async () => {
    __setTableRows([]);
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No images here yet. Press Add image to add one.');
  });
});

describe('Media Library drawer', () => {
  it('shows the full image, its facts and a link to the original', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    await screen.findAllByTestId('table-row');
    openFirstRow();
    const panel = drawer();
    expect(within(panel).getByRole('img', { name: 'Full image: Duncit logo' })).toHaveAttribute('src', logo.url);
    expect(panel).toHaveTextContent('512 × 256 px · 2 KB · image/png');
    expect(panel).toHaveTextContent('Asha, fmt:2026-11-20T10:00:00.000Z');
    expect(within(panel).getByText('brand')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Open the full image' })).toHaveAttribute('href', logo.url);
    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('media-drawer')).not.toBeInTheDocument());
  });

  it('says where a copied image came from, and someone when the adder is unknown', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByText('rowclick-1'));
    expect(screen.getByTestId('media-source-url')).toHaveTextContent('https://example.com/lamp.png');
    expect(drawer()).toHaveTextContent('Someone, fmt:');
  });

  it('copies the link and says so only when the copy landed', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    await screen.findAllByTestId('table-row');
    openFirstRow();
    fireEvent.click(screen.getByTestId('media-copy-link'));
    await waitFor(() => expect(screen.getByTestId('media-copy-link')).toHaveTextContent('Copied'));
    expect(writeText).toHaveBeenCalledWith(logo.url);
    fireEvent.click(screen.getByTestId('media-copy-link'));
    await waitFor(() => expect(screen.getByTestId('media-copy-link')).toHaveTextContent('Could not copy'));
  });

  it('deletes only after the confirm, then closes the drawer', async () => {
    dialogsMock.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'], mocks: [deleteAssetMock('a1')] });
    await screen.findAllByTestId('table-row');
    openFirstRow();
    fireEvent.click(screen.getByTestId('media-delete'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledTimes(1));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete Duncit logo?', destructive: true }));
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('media-delete'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Deleted: Duncit logo', 'success'));
    await waitFor(() => expect(screen.queryByTestId('media-drawer')).not.toBeInTheDocument());
  });

  it('says why a delete was refused and keeps the image open', async () => {
    dialogsMock.confirm.mockResolvedValue(true);
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'], mocks: [deleteAssetMock('a1', 'Access Denied')] });
    await screen.findAllByTestId('table-row');
    openFirstRow();
    fireEvent.click(screen.getByTestId('media-delete'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(expect.stringContaining('Access Denied'), 'error'));
    expect(drawer()).toBeInTheDocument();
  });

  it('renames an image and shows the new name in the drawer', async () => {
    const renamed = { ...logo, name: 'Duncit logo red' };
    renderWithProviders(<MediaLibraryPage />, {
      initialEntries: ['/studio/media'],
      mocks: [updateAssetMock('a1', { name: 'Duncit logo red', kind: 'LOGO', tags: ['brand', 'white'] }, renamed)],
    });
    await screen.findAllByTestId('table-row');
    openFirstRow();
    fireEvent.click(screen.getByTestId('media-edit'));
    const dialog = await screen.findByRole('dialog', { name: 'Change the image' });
    expect(within(dialog).queryByLabelText('Image')).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), { target: { value: 'Duncit logo red' } });
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Saved: Duncit logo red', 'success'));
    await waitFor(() => expect(within(drawer()).getByRole('heading', { name: 'Duncit logo red' })).toBeInTheDocument());
  });
});

describe('Adding an image from a tab', () => {
  it('opens Add on the kind of the tab it was pressed from (the dialog itself is media-asset-dialog.test.tsx)', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media?selectedtab=stickers'] });
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByTestId('media-add'));
    const dialog = await screen.findByRole('dialog', { name: 'Add an image' });
    expect(within(dialog).getByRole('combobox', { name: /^For/ })).toHaveTextContent('Sticker');
    fireEvent.click(within(dialog).getByTestId('media-asset-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add an image' })).not.toBeInTheDocument());
  });

  it('opens Add on logos from All', async () => {
    renderWithProviders(<MediaLibraryPage />, { initialEntries: ['/studio/media'] });
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByTestId('media-add'));
    expect(within(await screen.findByRole('dialog', { name: 'Add an image' })).getByRole('combobox', { name: /^For/ })).toHaveTextContent('Logo');
  });
});
