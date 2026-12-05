import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { addAssetErrorMock, addAssetMock, makeAsset, updateAssetMock } from '../mocks/banners.mock';
import type { MediaAsset, MediaAssetKind, MediaFolder } from '../../src/pages/media-library-page/queries';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));
/** The upload picker stands in as a link box plus a button that lands an uploaded file, as the real one hands back a CDN address. */
const UPLOADED = 'https://ik.imagekit.io/duncit/marketing/media_library/diwali-sticker.png';
vi.mock('../../src/components/MediaPickerField', () => ({
  default: ({ label, value, onChange, helperText }: { label: string; value: string; onChange: (url: string) => void; helperText?: string }) => (
    <div>
      <input aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
      <button type="button" onClick={() => onChange(UPLOADED)}>
        simulate-upload
      </button>
      <span>{helperText}</span>
    </div>
  ),
}));

/** The direct uploader video and sound files go through: a test decides what it answers and when. */
const uploader = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  useImagekitDirectUpload: () => ({ upload: uploader.upload, uploading: false }),
}));

import MediaAssetDialog from '../../src/pages/media-library-page/MediaAssetDialog';

const mount = (opts: { asset?: MediaAsset | null; kind?: MediaAssetKind; mocks?: MockedResponse[]; folder?: Pick<MediaFolder, 'id' | 'name' | 'storage'> } = {}) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithProviders(<MediaAssetDialog open asset={opts.asset ?? null} defaultKind={opts.kind ?? 'LOGO'} folder={opts.folder} onClose={onClose} onSaved={onSaved} />, { mocks: opts.mocks });
  return { onClose, onSaved, dialog: screen.getByRole('dialog') };
};
const nameBox = (dialog: HTMLElement) => within(dialog).getByRole('textbox', { name: /^Name/ });

afterEach(() => {
  vi.clearAllMocks();
});

describe('Adding an image to the Media Library', () => {
  it('adds a pasted public link, named after its file, as the kind it opened on', async () => {
    const url = 'https://cdn.example.com/brand/summer-logo.png';
    const saved = makeAsset({ id: 'a9', name: 'summer logo', url });
    const { dialog, onSaved, onClose } = mount({ mocks: [addAssetMock({ name: 'summer logo', kind: 'LOGO', url, tags: [] }, saved)] });
    expect(within(dialog).getByRole('heading', { name: 'Add a file' })).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Image'), { target: { value: url } });
    await waitFor(() => expect(nameBox(dialog)).toHaveValue('summer logo'));
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'a9', name: 'summer logo' })));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Added to the Media Library: summer logo', 'success');
    expect(onClose).toHaveBeenCalled();
  });

  it('adds an uploaded file as a sticker with its tags, keeping a name already typed', async () => {
    const input = { name: 'Lamp', kind: 'STICKER' as const, url: UPLOADED, tags: ['festive'] };
    const { dialog, onSaved } = mount({ kind: 'STICKER', mocks: [addAssetMock(input, makeAsset({ id: 'a8', name: 'Lamp', kind: 'STICKER' }))] });
    fireEvent.change(nameBox(dialog), { target: { value: 'Lamp' } });
    fireEvent.click(within(dialog).getByText('simulate-upload'));
    const tags = within(dialog).getByRole('combobox', { name: 'Tags' });
    fireEvent.change(tags, { target: { value: 'festive' } });
    fireEvent.keyDown(tags, { key: 'Enter' });
    expect(within(dialog).getByRole('button', { name: 'festive' })).toBeInTheDocument();
    expect(nameBox(dialog)).toHaveValue('Lamp');
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'a8' })));
  });

  it('asks for a picture, then for a https link, before sending anything', async () => {
    const { dialog, onSaved } = mount();
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    expect(await within(dialog).findByText('Upload a file or paste a link to one.')).toBeInTheDocument();
    expect(within(dialog).queryByText('Paste a full link that starts with https://')).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Image'), { target: { value: 'http://cdn.example.com/a.png' } });
    expect(await within(dialog).findByText('Paste a full link that starts with https://')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps the dialog open with the server reason when the link is refused, and closes on Cancel', async () => {
    const url = 'https://cdn.example.com/page.html';
    const { dialog, onSaved, onClose } = mount({ mocks: [addAssetErrorMock({ name: 'Brochure', kind: 'LOGO', url, tags: [] }, 'That link is not a PNG, JPEG, WebP or GIF image.')] });
    fireEvent.change(nameBox(dialog), { target: { value: 'Brochure' } });
    fireEvent.change(within(dialog).getByLabelText('Image'), { target: { value: url } });
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    expect(await within(dialog).findByTestId('media-asset-error')).toHaveTextContent('That link is not a PNG, JPEG, WebP or GIF image.');
    expect(nameBox(dialog)).toHaveValue('Brochure');
    expect(onSaved).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId('media-asset-cancel'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Changing a Media Library image', () => {
  it('changes only the name, kind and tags, never the picture', async () => {
    const logo = makeAsset();
    const input = { name: 'Duncit logo', kind: 'STICKER' as const, tags: ['brand', 'white'] };
    const { dialog, onSaved } = mount({ asset: logo, mocks: [updateAssetMock('a1', input, { ...logo, kind: 'STICKER' })] });
    expect(within(dialog).getByRole('heading', { name: 'Change the file' })).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Image')).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /^For/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Sticker' }));
    expect(await within(dialog).findByText('A small cut-out laid on top, like a badge; best as a PNG with a transparent background.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1', kind: 'STICKER' })));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Saved: Duncit logo', 'success');
  });
});

describe('Adding a video or a sound file', () => {
  const pick = (dialog: HTMLElement, files: File[]) => fireEvent.change(within(dialog).getByTestId('media-file-input'), { target: { files } });

  it('uploads a clip with its progress to the folder of the store chosen, and names it after the file', async () => {
    let finish: (url: string) => void = () => undefined;
    uploader.upload.mockImplementation((_file: File, _folder: string, onProgress: (pct: number) => void) => {
      onProgress(40);
      return new Promise<string>((resolve) => {
        finish = resolve;
      });
    });
    const url = 'https://server.test/media/marketing/media_library/vps/lamp-walk.mp4';
    const saved = makeAsset({ id: 'v1', name: 'lamp walk', kind: 'VIDEO', url });
    const { dialog, onSaved } = mount({ kind: 'VIDEO', mocks: [addAssetMock({ name: 'lamp walk', kind: 'VIDEO', url, tags: [], storage: 'VPS' }, saved)] });
    expect(within(dialog).getByTestId('media-file-input')).toHaveAttribute('accept', 'video/*');
    expect(within(dialog).queryByLabelText('Image')).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /^Keep it on/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Duncit server (VPS)' }));
    const file = new File(['x'], 'lamp-walk.mp4', { type: 'video/mp4' });
    pick(dialog, [file]);
    expect(await within(dialog).findByRole('progressbar', { name: 'Uploading, 40%' })).toBeInTheDocument();
    expect(within(dialog).getByTestId('media-file-url')).toBeDisabled();
    expect(uploader.upload).toHaveBeenCalledWith(file, '/marketing/media_library/vps', expect.any(Function), 'PORTALS');
    finish(url);
    await waitFor(() => expect(within(dialog).getByTestId('media-file-url')).toHaveValue(url));
    await waitFor(() => expect(nameBox(dialog)).toHaveValue('lamp walk'));
    expect(within(dialog).queryByRole('progressbar')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'v1' })));
  });

  it('says why an upload failed, and does nothing when no file was chosen', async () => {
    uploader.upload.mockRejectedValueOnce(new Error('The file is larger than 500 MB.'));
    const { dialog } = mount({ kind: 'AUDIO' });
    expect(within(dialog).getByTestId('media-file-input')).toHaveAttribute('accept', 'audio/*');
    pick(dialog, []);
    expect(uploader.upload).not.toHaveBeenCalled();
    pick(dialog, [new File(['x'], 'theme.mp3', { type: 'audio/mpeg' })]);
    expect(await within(dialog).findByText('The file is larger than 500 MB.')).toBeInTheDocument();
    expect(within(dialog).getByTestId('media-file-url')).toHaveValue('');
  });

  it('takes a Google Drive file link, filed in the folder it was added from', async () => {
    const url = 'https://drive.google.com/file/d/abc123/view';
    const { dialog, onSaved } = mount({
      kind: 'VIDEO',
      folder: { id: 'f2', name: 'Clips', storage: 'IMAGEKIT' },
      mocks: [addAssetMock({ name: 'Walk', kind: 'VIDEO', url, tags: [], folder_id: 'f2', storage: 'IMAGEKIT' }, makeAsset({ id: 'v3', name: 'Walk', kind: 'VIDEO' }))],
    });
    expect(within(dialog).getByTestId('media-asset-folder')).toHaveTextContent('It is saved in the folder Clips.');
    fireEvent.change(nameBox(dialog), { target: { value: 'Walk' } });
    fireEvent.change(within(dialog).getByTestId('media-file-url'), { target: { value: url } });
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'v3' })));
  });

  it('opens the device picker from the upload button, and asks for a file before saving', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    const { dialog, onSaved } = mount({ kind: 'VIDEO' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload from your device' }));
    expect(click).toHaveBeenCalled();
    click.mockRestore();
    fireEvent.change(nameBox(dialog), { target: { value: 'Walk' } });
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    expect(await within(dialog).findByText('Upload a file or paste a link to one.')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('a video stays a video: changing one offers only the Video kind', async () => {
    const { dialog } = mount({ asset: makeAsset({ kind: 'VIDEO', url: 'https://server.test/media/a.mp4' }) });
    expect(within(dialog).queryByTestId('media-file-url')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('combobox', { name: /^Keep it on/ })).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /^For/ }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Video']);
  });
});
