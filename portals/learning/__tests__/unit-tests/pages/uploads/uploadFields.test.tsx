import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CaptionsField from '../../../../src/pages/uploads/upload-dialog/CaptionsField';
import FilePickButton from '../../../../src/pages/uploads/upload-dialog/FilePickButton';
import ThumbnailField from '../../../../src/pages/uploads/upload-dialog/ThumbnailField';
import VideoFileField from '../../../../src/pages/uploads/upload-dialog/VideoFileField';

const pick = (testId: string, files: File[]) => fireEvent.change(screen.getByTestId(`${testId}-input`), { target: { files } });
const FILE = new File(['x'], 'a.mp4', { type: 'video/mp4' });

describe('FilePickButton', () => {
  it('opens the file chooser from the button and hands over the file that was chosen', () => {
    const onFile = vi.fn();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    render(<FilePickButton testId="pick" label="Choose" accept="video/*" onFile={onFile} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('pick-input')).toHaveAttribute('accept', 'video/*');
    pick('pick', [FILE]);
    expect(onFile).toHaveBeenCalledWith(FILE);
    click.mockRestore();
  });

  it('does nothing when the chooser is closed without a file', () => {
    const onFile = vi.fn();
    render(<FilePickButton testId="pick" label="Choose" accept="video/*" onFile={onFile} />);
    pick('pick', []);
    expect(onFile).not.toHaveBeenCalled();
  });

  it('can be disabled', () => {
    render(<FilePickButton testId="pick" label="Choose" accept="video/*" onFile={vi.fn()} disabled />);
    expect(screen.getByRole('button', { name: 'Choose' })).toBeDisabled();
  });
});

describe('VideoFileField', () => {
  const base = { url: '', durationSec: 0, sizeBytes: 0, hint: 'mp4, up to 100 MB.', stage: 'idle', pct: 0, error: null, onFile: vi.fn() } as const;

  it('offers Choose video with the allowed formats and size beside it', () => {
    render(<VideoFileField {...base} />);
    expect(screen.getByRole('button', { name: 'Choose video' })).toBeEnabled();
    expect(screen.getByText('mp4, up to 100 MB.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the length and size of an uploaded video and offers to replace it', () => {
    render(<VideoFileField {...base} url="https://cdn.test/a.mp4" durationSec={125} sizeBytes={4 * 1024 * 1024} />);
    expect(screen.getByRole('button', { name: 'Replace video' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Uploaded, length 2:05, 4 MB');
  });

  it('shows progress while the file uploads and blocks a second pick', () => {
    render(<VideoFileField {...base} stage="uploading" pct={40} />);
    expect(screen.getByRole('progressbar', { name: 'Uploading 40%' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByRole('status')).toHaveTextContent('Uploading 40%');
    expect(screen.getByRole('button', { name: 'Choose video' })).toBeDisabled();
  });

  it('says the video is being read before it uploads', () => {
    render(<VideoFileField {...base} stage="reading" />);
    expect(screen.getByRole('status')).toHaveTextContent('Reading the video');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows what went wrong, the pick\'s own problem before the form\'s', () => {
    const { rerender } = render(<VideoFileField {...base} fieldError="Upload the video file." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Upload the video file.');
    rerender(<VideoFileField {...base} fieldError="Upload the video file." error="The upload failed. Try again." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The upload failed. Try again.');
  });

  it('hands over a picked file', () => {
    const onFile = vi.fn();
    render(<VideoFileField {...base} onFile={onFile} />);
    pick('upload-video', [FILE]);
    expect(onFile).toHaveBeenCalledWith(FILE);
  });
});

describe('ThumbnailField', () => {
  const handlers = () => ({ onImage: vi.fn(), onPickFrame: vi.fn(), onRemove: vi.fn() });
  const base = { url: '', title: 'CRM basics', uploading: false, error: null, canPickFrame: false };

  it('offers only Choose image when there is no thumbnail and no video to take a frame from', () => {
    render(<ThumbnailField {...base} {...handlers()} />);
    expect(screen.getByRole('button', { name: 'Choose image' })).toBeEnabled();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use a frame of the video' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove image' })).not.toBeInTheDocument();
  });

  it('shows the thumbnail named by the video\'s title, and offers to replace or remove it', () => {
    const on = handlers();
    render(<ThumbnailField {...base} {...on} url="https://cdn.test/a.jpg" />);
    expect(screen.getByRole('img', { name: 'CRM basics' })).toHaveAttribute('src', 'https://cdn.test/a.jpg');
    expect(screen.getByRole('button', { name: 'Replace image' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    expect(on.onRemove).toHaveBeenCalledTimes(1);
  });

  it('takes a frame of the video that was just picked', () => {
    const on = handlers();
    render(<ThumbnailField {...base} {...on} canPickFrame />);
    fireEvent.click(screen.getByRole('button', { name: 'Use a frame of the video' }));
    expect(on.onPickFrame).toHaveBeenCalledTimes(1);
  });

  it('hands over a picked image', () => {
    const on = handlers();
    render(<ThumbnailField {...base} {...on} />);
    const image = new File(['x'], 'a.png', { type: 'image/png' });
    pick('upload-thumbnail', [image]);
    expect(on.onImage).toHaveBeenCalledWith(image);
  });

  it('says it is uploading and blocks the other buttons meanwhile', () => {
    render(<ThumbnailField {...base} {...handlers()} url="https://cdn.test/a.jpg" canPickFrame uploading />);
    expect(screen.getByRole('status')).toHaveTextContent('Uploading the thumbnail');
    expect(screen.getByRole('button', { name: 'Use a frame of the video' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove image' })).toBeDisabled();
  });

  it('shows the upload\'s problem before the form\'s', () => {
    const { rerender } = render(<ThumbnailField {...base} {...handlers()} fieldError="The thumbnail link must start with https://." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The thumbnail link must start with https://.');
    rerender(<ThumbnailField {...base} {...handlers()} fieldError="x" error="The thumbnail upload failed. Try again." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The thumbnail upload failed. Try again.');
  });
});

describe('CaptionsField', () => {
  const draft = { fileName: 'hi.vtt', cues: [{ start_ms: 0, end_ms: 1000, text: 'a' }, { start_ms: 1000, end_ms: 2000, text: 'b' }] };

  it('names the language the captions are for and offers to choose a file', () => {
    render(<CaptionsField draft={null} error={null} languageName="Hindi" onFile={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByText('Hindi captions (SRT or VTT)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose captions file' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove captions' })).not.toBeInTheDocument();
    expect(screen.getByText('Saved with the video, for the language chosen below.')).toBeInTheDocument();
  });

  it('shows the file that is ready with its line count, and clears it', () => {
    const onClear = vi.fn();
    render(<CaptionsField draft={draft} error={null} languageName="English" onFile={vi.fn()} onClear={onClear} />);
    expect(screen.getByRole('status')).toHaveTextContent('hi.vtt: 2 caption lines ready');
    expect(screen.getByRole('button', { name: 'Replace captions' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove captions' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('shows why a file could not be used and hands over a picked one', () => {
    const onFile = vi.fn();
    render(<CaptionsField draft={null} error="No caption lines were found in this file." languageName="English" onFile={onFile} onClear={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('No caption lines were found in this file.');
    const srt = new File(['x'], 'a.srt');
    pick('upload-captions', [srt]);
    expect(onFile).toHaveBeenCalledWith(srt);
  });
});
