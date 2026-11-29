import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { addAssetErrorMock, addAssetMock, makeAsset, updateAssetMock } from '../mocks/banners.mock';
import type { MediaAsset, MediaAssetKind } from '../../src/pages/media-library-page/queries';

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

import MediaAssetDialog from '../../src/pages/media-library-page/MediaAssetDialog';

const mount = (opts: { asset?: MediaAsset | null; kind?: MediaAssetKind; mocks?: MockedResponse[] } = {}) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithProviders(<MediaAssetDialog open asset={opts.asset ?? null} defaultKind={opts.kind ?? 'LOGO'} onClose={onClose} onSaved={onSaved} />, { mocks: opts.mocks });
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
    expect(within(dialog).getByRole('heading', { name: 'Add an image' })).toBeInTheDocument();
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
    expect(await within(dialog).findByText('Upload an image or paste a link to one.')).toBeInTheDocument();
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
    expect(within(dialog).getByRole('heading', { name: 'Change the image' })).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Image')).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /^For/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Sticker' }));
    expect(await within(dialog).findByText('A small cut-out laid on top, like a badge; best as a PNG with a transparent background.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('media-asset-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1', kind: 'STICKER' })));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Saved: Duncit logo', 'success');
  });
});
