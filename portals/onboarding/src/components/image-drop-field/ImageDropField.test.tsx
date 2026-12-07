/**
 * The image drop zone: a dropped or picked image goes to ImageKit and its URL
 * into the form; anything that is not an image, or is over the admin's size
 * cap, is refused with a message; an upload failure says why; a set picture
 * shows as a preview with Remove; and a drag that carries no file is left to
 * the canvas around it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const media = vi.hoisted(() => ({ upload: vi.fn(), uploading: false }));

vi.mock('@duncit/media-picker', () => ({
  useImagekitBase64Upload: () => ({ upload: media.upload, uploading: media.uploading }),
  useUploadCaps: () => ({ maxImageBytes: 2 * 1024 * 1024 }),
}));

import ImageDropField from './ImageDropField';

const onChange = vi.fn();
const png = (bytes = 10) => new File([new Uint8Array(bytes)], 'cover.png', { type: 'image/png' });

const renderField = (props: Partial<Parameters<typeof ImageDropField>[0]> = {}) =>
  render(<ImageDropField value={null} onChange={onChange} label="Cover image" folder="/surveys/external" testId="cover" {...props} />);

/** A drop as the browser hands it over: file drags list 'Files' among their types. */
const dropEvent = (files: File[], types = ['Files']) => ({ dataTransfer: { types, files } });

beforeEach(() => {
  onChange.mockReset();
  media.upload.mockReset();
  media.uploading = false;
});

describe('ImageDropField', () => {
  it('uploads a dropped image to the folder and hands back its URL', async () => {
    media.upload.mockResolvedValue({ url: 'https://ik.imagekit.io/cover.png' });
    renderField();
    const zone = screen.getByTestId('cover-zone');
    const file = png();

    fireEvent.dragOver(zone, dropEvent([file]));
    fireEvent.drop(zone, dropEvent([file]));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://ik.imagekit.io/cover.png'));
    expect(media.upload).toHaveBeenCalledWith(file, { folder: '/surveys/external' });
  });

  it('uploads a picked image, the pick button naming the field', async () => {
    media.upload.mockResolvedValue({ url: 'https://ik.imagekit.io/picked.png' });
    renderField();
    const input = screen.getByTestId('cover-input') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');

    fireEvent.click(screen.getByRole('button', { name: 'Choose an image for Cover image' }));
    expect(click).toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [png()] } });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://ik.imagekit.io/picked.png'));
    expect(input.value).toBe('');
  });

  it('refuses a file that is not an image', async () => {
    renderField();
    fireEvent.drop(screen.getByTestId('cover-zone'), dropEvent([new File(['x'], 'notes.pdf', { type: 'application/pdf' })]));
    expect(await screen.findByRole('alert')).toHaveTextContent('That file is not an image. Choose a JPG, PNG, WebP or GIF.');
    expect(media.upload).not.toHaveBeenCalled();
  });

  it('refuses an image over the size cap, naming the cap in MB', async () => {
    renderField();
    fireEvent.drop(screen.getByTestId('cover-zone'), dropEvent([png(2 * 1024 * 1024 + 1)]));
    expect(await screen.findByRole('alert')).toHaveTextContent('That image is too large. The limit is 2 MB.');
    expect(media.upload).not.toHaveBeenCalled();
  });

  it('says why an upload failed, and clears that once a new one succeeds', async () => {
    media.upload.mockRejectedValueOnce(new Error('ImageKit is down')).mockResolvedValueOnce({ url: 'https://ik.imagekit.io/ok.png' });
    renderField();
    const zone = screen.getByTestId('cover-zone');

    fireEvent.drop(zone, dropEvent([png()]));
    expect(await screen.findByRole('alert')).toHaveTextContent('ImageKit is down');

    fireEvent.drop(zone, dropEvent([png()]));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://ik.imagekit.io/ok.png'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores a pick that chose no file, and a drag that carries none', () => {
    renderField();
    fireEvent.change(screen.getByTestId('cover-input'), { target: { files: [] } });
    const zone = screen.getByTestId('cover-zone');
    fireEvent.dragOver(zone, dropEvent([], ['application/x-duncit-question']));
    fireEvent.drop(zone, dropEvent([], ['application/x-duncit-question']));
    fireEvent.dragLeave(zone);

    expect(media.upload).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('previews a set picture and Remove clears it', () => {
    renderField({ value: 'https://ik.imagekit.io/cover.png' });
    expect(screen.getByRole('img', { name: 'Cover image' })).toHaveAttribute('src', 'https://ik.imagekit.io/cover.png');
    expect(screen.queryByRole('button', { name: 'Choose an image for Cover image' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Cover image' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('shows the form error, a spinner while uploading, and a compact zone without label or hint', () => {
    media.uploading = true;
    renderField({ error: 'Add a picture to every option', compact: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Add a picture to every option');
    expect(screen.getByRole('progressbar', { name: 'Uploading image' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose an image for Cover image' })).toBeDisabled();
    expect(screen.queryByText('Cover image')).not.toBeInTheDocument();
    expect(screen.queryByText('Drop an image here')).not.toBeInTheDocument();
  });

  it('labels the full-size zone and gives the drop hint', () => {
    renderField({ testId: undefined });
    expect(screen.getByText('Cover image')).toBeInTheDocument();
    expect(screen.getByText('Drop an image here')).toBeInTheDocument();
  });
});
