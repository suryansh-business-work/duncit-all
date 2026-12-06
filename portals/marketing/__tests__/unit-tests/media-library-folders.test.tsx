import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import { __setTableRows } from './table-mock';
import { addAssetMock, makeAsset } from '../mocks/banners.mock';
import { browseMock, createFolderMock, deleteFolderMock, driveEntry, driveStatusMock, libraryDriveMock, makeFolder, moveMock } from '../mocks/media-library.mock';

/** Every call the page makes to build its table fetch, so a test can read the folder and store it pinned. */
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
const dialogsMock = vi.hoisted(() => ({ confirm: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => dialogsMock.confirm,
  notify: dialogsMock.notify,
}));
vi.mock('../../src/pages/activity-page/RunsGuide', () => ({ default: () => null }));
import MediaLibraryPage from '../../src/pages/media-library-page';

const diwali = makeFolder();
const clips = makeFolder({ id: 'f2', name: 'Clips', parent_id: 'f1', storage: 'VPS', file_count: 0, folder_count: 0 });
const shoot = makeFolder({ id: 'f3', name: 'Shoot', source: 'DRIVE', drive_folder_id: 'drv1', drive_url: 'https://drive.google.com/drive/folders/drv1' });
/** Fresh mocks for every mount: a mock's uses are counted down, so a shared one would run dry for later tests. */
const places = () => [
  browseMock(null, { folders: [diwali, shoot] }),
  browseMock('f1', { folder: diwali, path: [{ id: 'f1', name: 'Diwali' }], folders: [clips] }),
  browseMock('f2', { folder: clips, path: [{ id: 'f1', name: 'Diwali' }, { id: 'f2', name: 'Clips' }] }),
  browseMock('f3', { folder: shoot, path: [{ id: 'f3', name: 'Shoot' }] }),
];

/** Where the page has navigated to, so a test can read the folder and store in the address. */
function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.search}</output>;
}
/** `first` are matched before the standard places, so a test can make one place answer differently the first time. */
const mount = (entry: string, mocks: MockedResponse[] = [], first: MockedResponse[] = []) =>
  renderWithProviders(<MediaLibraryPage />, {
    initialEntries: [entry],
    mocks: [...first, ...places(), ...mocks],
    routes: (
      <Route
        path="/studio/media"
        element={
          <>
            <MediaLibraryPage />
            <Address />
          </>
        }
      />
    ),
  });
const lastOptions = () => fetchSpy.calls.at(-1)?.[3] as { extraVariables: Record<string, unknown> };
const address = () => screen.getByTestId('address').textContent;

beforeEach(() => {
  userCtx.roles = ['MARKETING_EDITOR'];
  __setTableRows([makeAsset()]);
  fetchSpy.calls = [];
});

afterEach(() => {
  __setTableRows([]);
  vi.clearAllMocks();
});

describe('browsing folders', () => {
  it('lists the files at the top of the library on every store, with its folders above them', async () => {
    mount('/studio/media');
    expect(await screen.findByTestId('media-folder-f1')).toHaveTextContent('Diwali (3 files, 1 folders)');
    expect(screen.getByTestId('media-folder-f3')).toHaveTextContent('Shoot (Google Drive)');
    expect(lastOptions().extraVariables).toEqual({ folder_id: 'ROOT', storage: null });
    expect(within(screen.getByTestId('media-folder-trail')).getByText('Media Library')).toBeInTheDocument();
  });

  it('opens a folder, then a folder in it, and steps back through the trail — all in the address', async () => {
    mount('/studio/media');
    fireEvent.click(await screen.findByTestId('media-folder-f1'));
    await waitFor(() => expect(address()).toBe('?folder=f1'));
    await waitFor(() => expect(lastOptions().extraVariables).toEqual({ folder_id: 'f1', storage: null }));
    fireEvent.click(await screen.findByTestId('media-folder-f2'));
    await waitFor(() => expect(address()).toBe('?folder=f2'));
    const trail = await screen.findByTestId('media-folder-trail');
    await waitFor(() => expect(within(trail).getByText('Clips')).toBeInTheDocument());
    fireEvent.click(within(trail).getByRole('button', { name: 'Diwali' }));
    await waitFor(() => expect(address()).toBe('?folder=f1'));
    fireEvent.click(within(screen.getByTestId('media-folder-trail')).getByRole('button', { name: 'Media Library' }));
    await waitFor(() => expect(address()).toBe(''));
  });

  it('narrows the list to one store and back to every store', async () => {
    mount('/studio/media?storage=VPS');
    await screen.findByTestId('media-folder-f1');
    expect(lastOptions().extraVariables).toEqual({ folder_id: 'ROOT', storage: 'VPS' });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Kept on' }));
    fireEvent.click(await screen.findByRole('option', { name: 'ImageKit' }));
    await waitFor(() => expect(address()).toBe('?storage=IMAGEKIT'));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Kept on' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Every store' }));
    await waitFor(() => expect(address()).toBe(''));
    expect(lastOptions().extraVariables).toEqual({ folder_id: 'ROOT', storage: null });
  });

  it('says when a folder cannot be opened and offers the way back to the top', async () => {
    mount('/studio/media?folder=gone', [browseMock('gone', {}, 'That Media Library folder does not exist or was removed.')]);
    const alert = await screen.findByTestId('media-folder-load-error');
    expect(alert).toHaveTextContent('That Media Library folder does not exist or was removed.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Media Library' }));
    await waitFor(() => expect(address()).toBe(''));
  });

  it('gives a reader the folders but no folder actions', async () => {
    userCtx.roles = ['MARKETING_READER'];
    mount('/studio/media?folder=f1');
    await screen.findByTestId('media-folder-f2');
    expect(screen.queryByTestId('media-folder-new')).not.toBeInTheDocument();
    expect(screen.queryByTestId('media-folder-edit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('media-folder-delete')).not.toBeInTheDocument();
  });
});

describe('folder actions', () => {
  it('opens New folder here and Change folder on the open one', async () => {
    mount('/studio/media?folder=f1');
    fireEvent.click(await screen.findByTestId('media-folder-new'));
    const add = await screen.findByRole('dialog', { name: 'New folder' });
    fireEvent.click(within(add).getByTestId('media-folder-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New folder' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('media-folder-edit'));
    const edit = await screen.findByRole('dialog', { name: 'Change the folder' });
    expect(within(edit).getByRole('textbox', { name: /^Folder name/ })).toHaveValue('Diwali');
  });

  it('deletes the open folder after the confirm and goes back to the folder it was in', async () => {
    dialogsMock.confirm.mockResolvedValue(true);
    mount('/studio/media?folder=f2', [deleteFolderMock('f2')]);
    await waitFor(() => expect(screen.getByTestId('media-folder-delete')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('media-folder-delete'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Folder deleted: Clips', 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete the folder Clips?', destructive: true }));
    await waitFor(() => expect(address()).toBe('?folder=f1'));
  });

  it('reads the folders again once a folder was made, so the new one shows', async () => {
    const fresh = makeFolder({ id: 'f9', name: 'Holi' });
    mount('/studio/media', [createFolderMock({ name: 'Holi', source: 'LIBRARY', parent_id: null, storage: 'AUTO' }, fresh)], [
      { ...browseMock(null, { folders: [diwali, shoot] }), maxUsageCount: 1 },
      browseMock(null, { folders: [diwali, shoot, fresh] }),
    ]);
    await screen.findByTestId('media-folder-f1');
    expect(screen.queryByTestId('media-folder-f9')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('media-folder-new'));
    const dialog = await screen.findByRole('dialog', { name: 'New folder' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Folder name/ }), { target: { value: 'Holi' } });
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    expect(await screen.findByTestId('media-folder-f9')).toHaveTextContent('Holi');
  });

  it('deleting a top-level folder goes back to the top', async () => {
    dialogsMock.confirm.mockResolvedValue(true);
    mount('/studio/media?folder=f1', [deleteFolderMock('f1')]);
    await waitFor(() => expect(screen.getByTestId('media-folder-delete')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('media-folder-delete'));
    await waitFor(() => expect(address()).toBe(''));
  });

  it('adds a file into the open folder, kept where the folder keeps files', async () => {
    const url = 'https://cdn.example.com/a/clip.mp4';
    mount('/studio/media?folder=f2&selectedtab=videos', [addAssetMock({ name: 'clip', kind: 'VIDEO', url, tags: [], folder_id: 'f2', storage: 'VPS' }, makeAsset({ id: 'v1', name: 'clip', kind: 'VIDEO' }))]);
    await waitFor(() => expect(screen.getByTestId('media-folder-trail')).toHaveTextContent('Clips'));
    fireEvent.click(await screen.findByTestId('media-add'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a file' });
    expect(within(dialog).getByTestId('media-asset-folder')).toHaveTextContent('It is saved in the folder Clips.');
    fireEvent.change(within(dialog).getByTestId('media-file-url'), { target: { value: url } });
    await waitFor(() => expect(within(dialog).getByRole('textbox', { name: /^Name/ })).toHaveValue('clip'));
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Added to the Media Library: clip', 'success'));
  });
});

describe('a Google Drive folder', () => {
  it('says Drive is read as the connected Google account when one is in use', async () => {
    mount('/studio/media?folder=f3', [driveStatusMock(true, 'admin@duncit.com'), libraryDriveMock('f3', 'drv1', [])]);
    const view = await screen.findByTestId('media-drive-view');
    const share = await within(view).findByTestId('media-drive-share');
    expect(share).toHaveTextContent('admin@duncit.com');
    expect(share).not.toHaveTextContent('reels@duncit.iam.gserviceaccount.com');
  });

  it('shows its Drive files instead of the library list, and Add copies one to the top of the library', async () => {
    const lamp = driveEntry();
    const saved = makeAsset({ id: 'v2', name: 'Lamp shoot', kind: 'VIDEO' });
    mount('/studio/media?folder=f3', [
      driveStatusMock(true),
      libraryDriveMock('f3', 'drv1', [lamp]),
      addAssetMock({ name: 'Lamp shoot', kind: 'VIDEO', url: 'https://drive.google.com/file/d/d1/view', tags: [] }, saved),
    ]);
    const view = await screen.findByTestId('media-drive-view');
    expect(screen.queryByRole('tab', { name: 'All' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('media-folder-new')).not.toBeInTheDocument();
    expect(screen.queryByTestId('media-store-filter')).not.toBeInTheDocument();
    expect(await within(view).findByTestId('media-drive-share')).toHaveTextContent('reels@duncit.iam.gserviceaccount.com');
    fireEvent.click(await within(view).findByRole('button', { name: 'Add Lamp shoot.mp4 to the library' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a file' });
    expect(within(dialog).getByTestId('media-asset-folder')).toHaveTextContent('It is saved at the top of the library');
    expect(within(dialog).getByTestId('media-file-url')).toHaveValue('https://drive.google.com/file/d/d1/view');
    expect(within(dialog).getByRole('combobox', { name: /^For/ })).toHaveTextContent('Video');
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Added to the Media Library: Lamp shoot', 'success'));
  });

  it('starts a Drive picture as a photo and a Drive sound as a sound file', async () => {
    mount('/studio/media?folder=f3', [
      driveStatusMock(true),
      libraryDriveMock('f3', 'drv1', [driveEntry({ id: 'p1', name: 'stage.jpg', kind: 'IMAGE', mime_type: 'image/jpeg' }), driveEntry({ id: 's1', name: 'theme.mp3', kind: 'AUDIO', mime_type: 'audio/mpeg' })]),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add stage.jpg to the library' }));
    let dialog = await screen.findByRole('dialog', { name: 'Add a file' });
    expect(within(dialog).getByRole('combobox', { name: /^For/ })).toHaveTextContent('Photo');
    fireEvent.click(within(dialog).getByTestId('media-asset-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Add theme.mp3 to the library' }));
    dialog = await screen.findByRole('dialog', { name: 'Add a file' });
    expect(within(dialog).getByRole('combobox', { name: /^For/ })).toHaveTextContent('Sound');
  });

  it('lets a reader look at a Drive folder without adding', async () => {
    userCtx.roles = ['MARKETING_READER'];
    mount('/studio/media?folder=f3', [driveStatusMock(true), libraryDriveMock('f3', 'drv1', [driveEntry()])]);
    expect(await screen.findByTestId('reel-drive-file-d1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /to the library/ })).not.toBeInTheDocument();
  });

  it('says when Google Drive is not connected', async () => {
    mount('/studio/media?folder=f3', [driveStatusMock(false)]);
    expect(await screen.findByTestId('media-drive-not-configured')).toHaveTextContent('Google Drive is not connected');
    expect(screen.queryByTestId('reel-drive-browser')).not.toBeInTheDocument();
  });
});

describe('moving a file', () => {
  it('files it in a folder picked in the dialog, then closes the drawer', async () => {
    mount('/studio/media', [moveMock(['a1'], 'f1')]);
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByText('rowclick-0'));
    fireEvent.click(screen.getByTestId('media-move'));
    const dialog = await screen.findByRole('dialog', { name: 'Move Duncit logo' });
    expect(within(dialog).getByTestId('media-move-submit')).toBeDisabled();
    // Drive folders are not offered.
    expect(within(dialog).queryByTestId('media-move-folder-f3')).not.toBeInTheDocument();
    fireEvent.click(await within(dialog).findByTestId('media-move-folder-f1'));
    await waitFor(() => expect(within(dialog).getByTestId('media-move-folder-f2')).toBeInTheDocument());
    fireEvent.click(within(dialog).getByTestId('media-move-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Moved: Duncit logo', 'success'));
    await waitFor(() => expect(screen.queryByTestId('media-drawer')).not.toBeInTheDocument());
  });

  it('says when the folder a file is in cannot be opened', async () => {
    __setTableRows([makeAsset({ folder_id: 'gone' })]);
    mount('/studio/media', [browseMock('gone', {}, 'That Media Library folder does not exist or was removed.')]);
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByText('rowclick-0'));
    fireEvent.click(screen.getByTestId('media-move'));
    const dialog = await screen.findByRole('dialog', { name: 'Move Duncit logo' });
    expect(await within(dialog).findByTestId('media-move-error')).toHaveTextContent('That Media Library folder does not exist or was removed.');
  });

  it('moves a file in a folder back to the top, and says why a move was refused', async () => {
    __setTableRows([makeAsset({ folder_id: 'f2' })]);
    mount('/studio/media?folder=f2', [moveMock(['a1'], null, 'Access Denied')]);
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByText('rowclick-0'));
    fireEvent.click(screen.getByTestId('media-move'));
    const dialog = await screen.findByRole('dialog', { name: 'Move Duncit logo' });
    await waitFor(() => expect(within(dialog).getByTestId('media-move-empty')).toBeInTheDocument());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Media Library' }));
    await waitFor(() => expect(within(dialog).getByTestId('media-move-folder-f1')).toBeInTheDocument());
    fireEvent.click(within(dialog).getByTestId('media-move-submit'));
    expect(await within(dialog).findByTestId('media-move-error')).toHaveTextContent('Access Denied');
    fireEvent.click(within(dialog).getByTestId('media-move-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Move Duncit logo' })).not.toBeInTheDocument());
  });
});
