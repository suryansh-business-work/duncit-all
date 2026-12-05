import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { MEDIA_ASSETS_TABLE, MEDIA_LIBRARY_BROWSE, ROOT_FOLDER } from '../../src/pages/media-library-page/queries';
import { REEL_DRIVE_FOLDER } from '../../src/pages/reels/queries';
import SourcesPanel from '../../src/pages/reels/studio/sources/SourcesPanel';
import type { ReelActions } from '../../src/pages/reels/studio/useReelActions';
import { renderWithProviders } from '../testkit';
import { answerQuery, queryOptions, reelAsset, reelProject, resetApollo } from '../mocks/reel-apollo-mock';
import { makeAsset } from '../mocks/banners.mock';
import { driveEntry, makeFolder } from '../mocks/media-library.mock';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => vi.fn(),
}));

const actions = (): ReelActions => ({
  addDriveFiles: vi.fn(async () => undefined),
  adding: false,
  addStockItems: vi.fn(async () => true),
  addingStock: false,
  addUploads: vi.fn(async () => true),
  addingUploads: false,
  removeAsset: vi.fn(async () => undefined),
  restoreVersion: vi.fn(async () => undefined),
  saveDetails: vi.fn(async () => true),
  saving: false,
  setCover: vi.fn(async () => undefined),
  settingCover: false,
});

const diwali = makeFolder();
const shoot = makeFolder({ id: 'f3', name: 'Shoot', source: 'DRIVE', drive_folder_id: 'drv1' });
const clip = makeAsset({ id: 'v1', name: 'Lamp walk', kind: 'VIDEO', url: 'https://server.test/media/lamp.mp4', thumbnail_url: '', width: 0, height: 0, size_bytes: 2048, storage: 'VPS' });
const logo = makeAsset();
const theme = makeAsset({ id: 's1', name: 'Theme', kind: 'AUDIO', url: 'https://ik.imagekit.io/d/theme.mp3', thumbnail_url: '' });

const browse = (over: Record<string, unknown> = {}) => answerQuery(MEDIA_LIBRARY_BROWSE, { data: { mediaLibraryBrowse: { folder: null, path: [], folders: [diwali, shoot], ...over } } });
const files = (rows: unknown[], total = rows.length) => answerQuery(MEDIA_ASSETS_TABLE, { data: { mediaAssetsTable: { rows, total } } });
const openShelf = (studio = actions(), assets = [reelAsset({ id: 'held', url: logo.url })]) => {
  renderWithProviders(<SourcesPanel project={reelProject({ assets })} actions={studio} onEditDetails={vi.fn()} />, { initialEntries: ['/reels/r1?sources=library'] });
  return studio;
};

beforeEach(() => {
  resetApollo();
});

describe('the Media Library shelf', () => {
  it('lists the top of the library — its folders, then its files — and adds a file to the reel by its stored address', () => {
    browse();
    files([clip, logo, theme]);
    const studio = openShelf();
    expect(screen.getByTestId('reel-library-tab')).toBeInTheDocument();
    expect(queryOptions.get(MEDIA_ASSETS_TABLE)?.variables).toEqual({ query: { search: null, page: 1, page_size: 50, sort_by: 'created_at', sort_dir: 'desc' }, folder_id: ROOT_FOLDER });
    expect(screen.getByTestId('reel-library-folder-f1')).toHaveTextContent('Diwali');
    expect(screen.getByTestId('reel-library-folder-f3')).toHaveTextContent('Google Drive folder');
    expect(within(screen.getByTestId('reel-library-file-v1')).getByText('2 KB')).toBeInTheDocument();
    // A file the reel already holds shows a tick, not the button.
    expect(screen.queryByTestId('reel-library-add-a1')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('reel-library-file-a1')).getByTitle('Already in the reel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Lamp walk to the reel' }));
    expect(studio.addUploads).toHaveBeenCalledWith([{ url: clip.url, name: 'Lamp walk', width: 0, height: 0, size_bytes: 2048 }]);
  });

  it('opens a library folder, searches it, and steps back to the top', () => {
    browse();
    files([]);
    openShelf();
    browse({ folder: diwali, path: [{ id: 'f1', name: 'Diwali' }], folders: [] });
    fireEvent.click(within(screen.getByTestId('reel-library-folder-f1')).getByRole('button'));
    expect(queryOptions.get(MEDIA_LIBRARY_BROWSE)?.variables).toEqual({ folder_id: 'f1' });
    expect(queryOptions.get(MEDIA_ASSETS_TABLE)?.variables).toMatchObject({ folder_id: 'f1' });
    expect(screen.getByTestId('reel-library-empty')).toHaveTextContent('No files in this folder.');
    fireEvent.change(screen.getByTestId('reel-library-search'), { target: { value: ' lamp ' } });
    expect(queryOptions.get(MEDIA_ASSETS_TABLE)?.variables).toMatchObject({ query: expect.objectContaining({ search: 'lamp' }) });
    browse();
    fireEvent.click(screen.getByRole('button', { name: 'Media Library' }));
    expect(queryOptions.get(MEDIA_LIBRARY_BROWSE)?.variables).toEqual({ folder_id: null });
  });

  it('opens a Drive folder of the library as Drive footage, added the way the reel’s own Drive clips are', () => {
    browse();
    files([]);
    answerQuery(REEL_DRIVE_FOLDER, { data: { reelDriveFolder: { id: 'drv1', name: 'Shoot', truncated: false, entries: [driveEntry(), driveEntry({ id: 'd2', name: 'held.mp4' })] } } });
    const studio = openShelf(actions(), [reelAsset({ id: 'held', drive_file_id: 'd2' }), reelAsset({ id: 'up', drive_file_id: '' })]);
    browse({ folder: shoot, path: [{ id: 'f3', name: 'Shoot' }], folders: [] });
    fireEvent.click(within(screen.getByTestId('reel-library-folder-f3')).getByRole('button'));
    expect(screen.getByTestId('reel-drive-browser')).toBeInTheDocument();
    expect(screen.queryByTestId('reel-library-files')).not.toBeInTheDocument();
    expect(queryOptions.get(REEL_DRIVE_FOLDER)?.variables).toEqual({ folder: 'drv1' });
    expect(screen.queryByTestId('reel-drive-add-d2')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('reel-drive-add-d1'));
    expect(studio.addDriveFiles).toHaveBeenCalledWith(['d1'], [expect.objectContaining({ id: 'd1' })]);
  });

  it('says plainly when the library cannot be read — a person without Media Library access sees why', () => {
    answerQuery(MEDIA_LIBRARY_BROWSE, { error: new Error('Access Denied') });
    files([]);
    openShelf();
    expect(screen.getByTestId('reel-library-browse-error')).toHaveTextContent('Access Denied');
    expect(screen.queryByTestId('reel-library-files')).not.toBeInTheDocument();
  });

  it('says when a folder’s files cannot be read, shows a spinner while they load, and how to find the rest of a large folder', () => {
    browse({ folders: [] });
    answerQuery(MEDIA_ASSETS_TABLE, { error: new Error('Network down') });
    const { unmount } = renderWithProviders(<SourcesPanel project={reelProject()} actions={actions()} onEditDetails={vi.fn()} />, { initialEntries: ['/reels/r1?sources=library'] });
    expect(screen.getByTestId('reel-library-error')).toHaveTextContent('Network down');
    unmount();
    answerQuery(MEDIA_ASSETS_TABLE, { loading: true });
    const second = renderWithProviders(<SourcesPanel project={reelProject()} actions={actions()} onEditDetails={vi.fn()} />, { initialEntries: ['/reels/r1?sources=library'] });
    expect(screen.queryByTestId('reel-library-empty')).not.toBeInTheDocument();
    second.unmount();
    files([clip], 120);
    renderWithProviders(<SourcesPanel project={reelProject()} actions={actions()} onEditDetails={vi.fn()} />, { initialEntries: ['/reels/r1?sources=library'] });
    expect(screen.getByTestId('reel-library-more')).toHaveTextContent('Showing the newest 1 of 120. Search to find the rest.');
  });
});
