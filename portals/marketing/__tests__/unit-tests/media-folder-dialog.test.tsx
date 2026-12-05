import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { createFolderMock, makeFolder, updateFolderMock } from '../mocks/media-library.mock';
import type { MediaFolder } from '../../src/pages/media-library-page/queries';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));
import MediaFolderDialog from '../../src/pages/media-library-page/MediaFolderDialog';

const mount = (opts: { folder?: MediaFolder | null; parentId?: string | null; mocks?: MockedResponse[] } = {}) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithProviders(<MediaFolderDialog open folder={opts.folder ?? null} parentId={opts.parentId ?? null} onClose={onClose} onSaved={onSaved} />, { mocks: opts.mocks });
  return { onClose, onSaved, dialog: screen.getByRole('dialog') };
};
const nameBox = (dialog: HTMLElement) => within(dialog).getByRole('textbox', { name: /^Folder name/ });
const choose = async (dialog: HTMLElement, field: RegExp, option: string) => {
  fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: field }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('making a folder', () => {
  it('makes a library folder inside the open one, keeping its files on the store chosen', async () => {
    const saved = makeFolder({ id: 'f9', name: 'Clips', parent_id: 'f1', storage: 'VPS' });
    const { dialog, onSaved, onClose } = mount({ parentId: 'f1', mocks: [createFolderMock({ name: 'Clips', source: 'LIBRARY', parent_id: 'f1', storage: 'VPS' }, saved)] });
    expect(within(dialog).getByRole('heading', { name: 'New folder' })).toBeInTheDocument();
    expect(within(dialog).getByText('Holds files you add to the library.')).toBeInTheDocument();
    fireEvent.change(nameBox(dialog), { target: { value: 'Clips' } });
    await choose(dialog, /^Keep it on/, 'Duncit server (VPS)');
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'f9' })));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Folder made: Clips', 'success');
    expect(onClose).toHaveBeenCalled();
  });

  it('links a Google Drive folder at the top of the library, asking for its link first', async () => {
    const url = 'https://drive.google.com/drive/folders/abc';
    const saved = makeFolder({ id: 'f8', name: 'Shoot', source: 'DRIVE', drive_folder_id: 'abc', drive_url: url });
    const { dialog, onSaved } = mount({ mocks: [createFolderMock({ name: 'Shoot', source: 'DRIVE', parent_id: null, drive_url: url }, saved)] });
    fireEvent.change(nameBox(dialog), { target: { value: 'Shoot' } });
    await choose(dialog, /^What it is/, 'Google Drive folder');
    expect(within(dialog).queryByRole('combobox', { name: /^Keep it on/ })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    expect(await within(dialog).findByText('Paste the Google Drive folder link.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Google Drive folder link/ }), { target: { value: url } });
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'f8' })));
  });

  it('keeps the dialog open with the server reason, and closes on Cancel', async () => {
    const { dialog, onSaved, onClose } = mount({ mocks: [createFolderMock({ name: 'Diwali', source: 'LIBRARY', parent_id: null, storage: 'AUTO' }, makeFolder(), 'A folder with that name is already there.')] });
    fireEvent.change(nameBox(dialog), { target: { value: 'Diwali' } });
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    expect(await within(dialog).findByTestId('media-folder-error')).toHaveTextContent('A folder with that name is already there.');
    expect(onSaved).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId('media-folder-cancel'));
    expect(onClose).toHaveBeenCalled();
  });
});

it('stays open and says nothing when the server answers without a folder', async () => {
  const { dialog, onSaved } = mount({ mocks: [{ ...createFolderMock({ name: 'Diwali', source: 'LIBRARY', parent_id: null, storage: 'AUTO' }, makeFolder()), result: { data: { createMediaFolder: null } } }] });
  fireEvent.change(nameBox(dialog), { target: { value: 'Diwali' } });
  fireEvent.click(within(dialog).getByTestId('media-folder-save'));
  await waitFor(() => expect(within(dialog).getByTestId('media-folder-save')).not.toBeDisabled());
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(onSaved).not.toHaveBeenCalled();
  expect(dialogsMock.notify).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

describe('changing a folder', () => {
  it('renames a library folder and changes where it keeps files, but not what it is', async () => {
    const folder = makeFolder();
    const { dialog, onSaved } = mount({ folder, mocks: [updateFolderMock('f1', { name: 'Diwali 2026', storage: 'IMAGEKIT' }, { ...folder, name: 'Diwali 2026', storage: 'IMAGEKIT' })] });
    expect(within(dialog).getByRole('heading', { name: 'Change the folder' })).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: /^What it is/ })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(nameBox(dialog), { target: { value: 'Diwali 2026' } });
    await choose(dialog, /^Keep it on/, 'ImageKit');
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Diwali 2026' })));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Folder saved: Diwali 2026', 'success');
  });

  it('keeps a Drive folder’s link when the field is left empty', async () => {
    const folder = makeFolder({ id: 'f3', name: 'Shoot', source: 'DRIVE', drive_folder_id: 'abc' });
    const { dialog, onSaved } = mount({ folder, mocks: [updateFolderMock('f3', { name: 'Shoot', drive_url: null }, folder)] });
    expect(within(dialog).getByText('Paste another folder link to point it elsewhere; leave it empty to keep the current one.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('media-folder-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
});
