import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { driveFile, importMock, permission, permissionsMock, searchMock, shareMock, sharedDrivesMock, unshareMock } from '../mocks/google-drive.mock';
import { listingInput, sharedDriveName } from '../../src/pages/google-drive-page/browse/listing';

vi.mock('@duncit/table', async () => import('./table-mock'));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: string) => `fmt:${d}` }),
}));
const dialogsMock = vi.hoisted(() => ({ confirm: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => dialogsMock.confirm,
  notify: dialogsMock.notify,
}));
import BrowsePanel from '../../src/pages/google-drive-page/browse/BrowsePanel';

const MANAGER = { read: true, manage: true, import: true };
const READER = { read: true, manage: false, import: false };
const reels = driveFile({ id: 'reels', name: 'Reels', kind: 'FOLDER', size_bytes: 0, download_url: '', thumbnail_url: '' });
const clip = driveFile();
const MY_DRIVE = { page_size: 100, scope: 'MY_DRIVE' as const };

const mount = (mocks: MockedResponse[], powers = MANAGER) => renderWithProviders(<BrowsePanel powers={powers} />, { mocks: [sharedDrivesMock([{ id: 'sd1', name: 'Marketing' }]), ...mocks] });
const rowNamed = (name: string) =>
  waitFor(() => {
    const row = screen.getAllByTestId('table-row').find((item) => item.textContent?.includes(name));
    expect(row).toBeDefined();
    return row as HTMLElement;
  });
const closeDrawer = async () => {
  fireEvent.click(within(screen.getByTestId('drive-file-drawer')).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByTestId('drive-file-drawer')).not.toBeInTheDocument());
};
const openRow = async (name: string) => fireEvent.click(within(await rowNamed(name)).getByText(/rowclick/));

beforeEach(() => dialogsMock.confirm.mockResolvedValue(true));
afterEach(() => vi.clearAllMocks());

describe('what the listing asks Drive for', () => {
  it('lists My Drive, Shared with me or everything, and a Shared Drive from its root folder', () => {
    expect(listingInput({ place: 'MY_DRIVE', kind: null, text: '', trail: [] })).toEqual(MY_DRIVE);
    expect(listingInput({ place: 'SHARED_WITH_ME', kind: 'VIDEO', text: '', trail: [] })).toEqual({ page_size: 100, kind: 'VIDEO', scope: 'SHARED_WITH_ME' });
    expect(listingInput({ place: 'drive:sd1', kind: null, text: '', trail: [] })).toEqual({ page_size: 100, folder: 'sd1' });
  });

  it('searches everything from My Drive, within a Shared Drive, or within the open folder', () => {
    expect(listingInput({ place: 'MY_DRIVE', kind: null, text: 'cake', trail: [] })).toEqual({ page_size: 100, text: 'cake', scope: 'ALL' });
    expect(listingInput({ place: 'drive:sd1', kind: null, text: 'cake', trail: [] })).toEqual({ page_size: 100, text: 'cake', shared_drive_id: 'sd1' });
    expect(listingInput({ place: 'ALL', kind: 'IMAGE', text: 'logo', trail: [{ id: 'f9', name: 'Logos' }] })).toEqual({ page_size: 100, kind: 'IMAGE', text: 'logo', folder: 'f9' });
  });
});

describe('the name of a Shared Drive', () => {
  it('is its name once the drives are in, and its id until then', () => {
    expect(sharedDriveName('sd1', [{ id: 'sd1', name: 'Marketing' }])).toBe('Marketing');
    expect(sharedDriveName('sd1', [])).toBe('sd1');
  });
});

describe('Browse', () => {
  it('lists My Drive, opens a folder in place, and goes back up the trail', async () => {
    mount([searchMock(MY_DRIVE, [reels, clip]), searchMock({ page_size: 100, folder: 'reels' }, [driveFile({ id: 'r1', name: 'Smashers.mov' })])]);
    expect(await rowNamed('Cake Canvas.mp4')).toHaveTextContent('50.0 MB');
    expect(await rowNamed('Reels')).toHaveTextContent('—');
    await openRow('Reels');
    expect(await rowNamed('Smashers.mov')).toBeInTheDocument();
    expect(screen.getByTestId('drive-trail')).toHaveTextContent('Reels');
    fireEvent.click(screen.getByTestId('drive-trail-0'));
    await waitFor(() => expect(screen.getByTestId('drive-trail')).toHaveTextContent(/^My Drive$/));
    expect(screen.queryByTestId('drive-trail-0')).not.toBeInTheDocument();
  });

  it('filters by kind, searches, and moves to a Shared Drive', async () => {
    mount([
      searchMock(MY_DRIVE, [clip]),
      searchMock({ ...MY_DRIVE, kind: 'IMAGE' }, [driveFile({ id: 'i1', name: 'Logo.png', kind: 'IMAGE', owners: [] })]),
      searchMock({ page_size: 100, kind: 'IMAGE', text: 'nothing', scope: 'ALL' }, []),
      searchMock({ page_size: 100, kind: 'IMAGE', folder: 'sd1' }, [driveFile({ id: 's1', name: 'Brand kit.pdf', kind: 'PDF' })]),
    ]);
    await rowNamed('Cake Canvas.mp4');
    fireEvent.click(screen.getByTestId('drive-kind-IMAGE'));
    expect(await rowNamed('Logo.png')).toBeInTheDocument();
    expect(screen.getByTestId('drive-kind-IMAGE')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByTestId('drive-search'), { target: { value: ' nothing ' } });
    fireEvent.click(screen.getByTestId('drive-search-go'));
    expect(await screen.findByText('Nothing matches that search.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('drive-place'), { target: { value: 'drive:sd1' } });
    expect(await rowNamed('Brand kit.pdf')).toBeInTheDocument();
    expect(screen.getByTestId('drive-trail')).toHaveTextContent('Marketing');
  });

  it('says when a folder is empty', async () => {
    mount([searchMock(MY_DRIVE, [])]);
    expect(await screen.findByText('Nothing here.')).toBeInTheDocument();
  });

  it('loads the next page on demand, and warns when Google could not search everything', async () => {
    mount([searchMock(MY_DRIVE, [clip], { next: 'p2', incomplete: true }), searchMock({ ...MY_DRIVE, page_token: 'p2' }, [driveFile({ id: 'f2', name: 'Second.mp4' })])]);
    expect(await screen.findByTestId('drive-incomplete')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('drive-load-more'));
    await waitFor(() => expect(screen.queryByTestId('drive-load-more')).not.toBeInTheDocument());
  });

  it('reports a page that could not be loaded, and a listing that failed', async () => {
    const { unmount } = mount([searchMock(MY_DRIVE, [clip], { next: 'p2' }), searchMock({ ...MY_DRIVE, page_token: 'p2' }, [], { fail: 'Page expired' })]);
    fireEvent.click(await screen.findByTestId('drive-load-more'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Page expired', 'error'));
    unmount();
    mount([searchMock(MY_DRIVE, [], { fail: 'Drive refused' })]);
    expect(await screen.findByText('Drive refused')).toBeInTheDocument();
  });
});

describe('a file', () => {
  const drawer = () => screen.getByTestId('drive-file-drawer');

  it('plays a video, links to Drive and the download, shows its facts, and closes', async () => {
    mount([searchMock(MY_DRIVE, [clip]), permissionsMock('f1', [permission()])]);
    await openRow('Cake Canvas.mp4');
    expect(await screen.findByTestId('drive-preview-video')).toHaveAttribute('src', clip.download_url);
    expect(screen.getByTestId('drive-open')).toHaveAttribute('href', clip.web_view_link);
    expect(screen.getByTestId('drive-download')).toHaveAttribute('href', clip.download_url);
    expect(drawer()).toHaveTextContent('1080 × 1920');
    expect(await within(drawer()).findByText('Duncit Admin')).toBeInTheDocument();
    expect(screen.queryByTestId('drive-unshare-p1')).not.toBeInTheDocument();
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('drive-file-drawer')).not.toBeInTheDocument());
  });

  it('filters the loaded files by name or owner, and plays a video that has no preview frame without one', async () => {
    const bare = driveFile({ id: 'v2', name: 'Smashers.mov', thumbnail_url: '', owners: ['host@duncit.com'] });
    mount([searchMock(MY_DRIVE, [clip, bare]), permissionsMock('v2', [])]);
    await rowNamed('Cake Canvas.mp4');
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'HOST@' } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    await openRow('Smashers.mov');
    expect(await screen.findByTestId('drive-preview-video')).not.toHaveAttribute('poster');
  });

  it('plays a sound file, shows a picture, and has no preview or facts for a bare document', async () => {
    const song = driveFile({ id: 'a1', name: 'Song.mp3', kind: 'AUDIO' });
    const photo = driveFile({ id: 'i1', name: 'Photo.jpg', kind: 'IMAGE', thumbnail_url: '' });
    const doc = driveFile({ id: 'd1', name: 'Plan', kind: 'DOCUMENT', thumbnail_url: '', download_url: '', web_view_link: '', size_bytes: 0, width: 0, height: 0, mime_type: '', owners: [], created_at: '', modified_at: '' });
    mount([searchMock(MY_DRIVE, [song, photo, doc]), permissionsMock('a1', []), permissionsMock('i1', []), permissionsMock('d1', [], 'No access')]);
    await openRow('Song.mp3');
    expect(await screen.findByTestId('drive-preview-audio')).toBeInTheDocument();
    await closeDrawer();
    await openRow('Photo.jpg');
    expect(await screen.findByTestId('drive-preview-image')).toHaveAttribute('src', photo.download_url);
    await closeDrawer();
    await openRow('Plan');
    await waitFor(() => expect(screen.queryByTestId('drive-preview-image')).not.toBeInTheDocument());
    expect(screen.queryByTestId('drive-open')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drive-import')).not.toBeInTheDocument();
    expect(await within(drawer()).findByText('No access')).toBeInTheDocument();
  });

  it('copies a file into the Media Library and says how it went', async () => {
    mount([searchMock(MY_DRIVE, [clip]), permissionsMock('f1', []), importMock('f1', { ok: true }), importMock('f1', { ok: false, error: 'Too large' }), importMock('f1', null), importMock('f1', null, 'Server down')]);
    await openRow('Cake Canvas.mp4');
    const button = await screen.findByTestId('drive-import');
    fireEvent.click(button);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenLastCalledWith('Cake Canvas.mp4 is in the Media Library.', 'success'));
    fireEvent.click(button);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenLastCalledWith('Too large', 'error'));
    fireEvent.click(button);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenLastCalledWith('That file could not be added to the Media Library.', 'error'));
    fireEvent.click(button);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenLastCalledWith('Server down', 'error'));
  });

  it('lets a manager share a file and take access away, never from its owner', async () => {
    const viewer = permission({ id: 'p2', role: 'reader', display_name: '', email: 'host@duncit.com' });
    const link = permission({ id: 'p3', type: 'anyone', role: 'mystery', display_name: '', email: '' });
    mount([
      searchMock(MY_DRIVE, [clip]),
      permissionsMock('f1', [permission(), viewer, link]),
      shareMock({ file: 'f1', type: 'USER', role: 'READER', email: 'team@duncit.com', notify: true }),
      unshareMock('f1', 'p2'),
      unshareMock('f1', 'p3', 'Cannot remove'),
    ]);
    await openRow('Cake Canvas.mp4');
    expect(await within(drawer()).findByText('host@duncit.com')).toBeInTheDocument();
    expect(within(drawer()).getByText('Other access')).toBeInTheDocument();
    expect(screen.queryByTestId('drive-unshare-p1')).not.toBeInTheDocument();
    fireEvent.change(within(screen.getByTestId('drive-share-form')).getByRole('textbox', { name: /Email address/ }), { target: { value: 'team@duncit.com' } });
    fireEvent.click(screen.getByTestId('drive-share-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Cake Canvas.mp4 is shared.', 'success'));
    fireEvent.click(screen.getByTestId('drive-unshare-p2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('host@duncit.com can no longer open Cake Canvas.mp4.', 'success'));
    fireEvent.click(screen.getByTestId('drive-unshare-p3'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Cannot remove', 'error'));
  });

  it('keeps access when the removal is cancelled, and reports a refused share', async () => {
    dialogsMock.confirm.mockResolvedValueOnce(false);
    mount([
      searchMock(MY_DRIVE, [clip]),
      permissionsMock('f1', [permission({ id: 'p2', role: 'writer', display_name: '', email: '', domain: 'duncit.com' })]),
      shareMock({ file: 'f1', type: 'USER', role: 'READER', email: 'team@duncit.com', notify: true }, 'Sharing is off'),
    ]);
    await openRow('Cake Canvas.mp4');
    fireEvent.click(await screen.findByTestId('drive-unshare-p2'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('duncit.com') })));
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    fireEvent.change(within(screen.getByTestId('drive-share-form')).getByRole('textbox', { name: /Email address/ }), { target: { value: 'team@duncit.com' } });
    fireEvent.click(screen.getByTestId('drive-share-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Sharing is off', 'error'));
  });

  it('only shows who has access to a reader, and nothing to share on a file Drive will not let this identity share', async () => {
    const locked = driveFile({ id: 'f3', name: 'Locked.mp4', can_share: false });
    mount([searchMock(MY_DRIVE, [clip, locked]), permissionsMock('f1', [permission({ id: 'p2', role: 'reader' })]), permissionsMock('f3', [])], READER);
    await openRow('Cake Canvas.mp4');
    expect(await within(drawer()).findByText('Viewer')).toBeInTheDocument();
    expect(screen.queryByTestId('drive-share-form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drive-import')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drive-unshare-p2')).not.toBeInTheDocument();
  });
});
