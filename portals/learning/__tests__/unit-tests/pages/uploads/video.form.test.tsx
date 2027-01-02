import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import VideoForm from '../../../../src/pages/uploads/upload-dialog/video.form';
import { blankVideoValues, toVideoValues } from '../../../../src/pages/uploads/upload-dialog/video.types';
import { renderScreen, sentNamed, type SentOperation } from '../../helpers/render';
import { videoRow, videosPage } from '../../helpers/uploadsKit';

const MB = 1024 * 1024;
const h = vi.hoisted(() => ({
  caps: { maxVideoBytes: 100 * 1024 * 1024, maxImageBytes: 5 * 1024 * 1024, allowedVideoFormats: ['mp4', 'webm'] },
  direct: vi.fn(),
  uploadImage: vi.fn(),
  readDuration: vi.fn(),
  capture: vi.fn(),
}));

vi.mock('@duncit/media-picker', () => ({ useUploadCaps: () => h.caps, directUploadToImagekit: h.direct, uploadImageToImagekit: h.uploadImage }));
vi.mock('../../../../src/pages/uploads/mediaProbe', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../src/pages/uploads/mediaProbe')>()),
  readVideoDuration: h.readDuration,
  captureVideoFrame: h.capture,
}));

const sized = (name: string, type: string, size: number) => Object.defineProperty(new File(['x'], name, { type }), 'size', { value: size });
const VIDEO = sized('lesson.mp4', 'video/mp4', 4 * MB);
const IMAGE = sized('cover.png', 'image/png', MB);
const CAPTIONS = Object.assign(new File([''], 'en.vtt'), { text: () => Promise.resolve('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello\n') });
const PLAYLISTS = videosPage([videoRow('a', { playlist: 'Basics' }), videoRow('b', { playlist: 'Advanced' })]);

const onSubmit = vi.fn();
function mount(initial = blankVideoValues({ portal: 'crm' }), errorMessage: string | null = null) {
  const sent: SentOperation[] = [];
  renderScreen(<VideoForm initialValues={initial} errorMessage={errorMessage} onSubmit={onSubmit} />, { LearningPortalVideos: PLAYLISTS }, '/', sent);
  return sent;
}
const pick = (testId: string, file: File) => fireEvent.change(screen.getByTestId(`${testId}-input`), { target: { files: [file] } });
const submit = () => fireEvent.submit(screen.getByTestId('learning-video-form'));
const type = (name: RegExp | string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  h.readDuration.mockResolvedValue(125);
  h.direct.mockResolvedValue('https://cdn.test/lesson.mp4');
  h.uploadImage.mockResolvedValue({ url: 'https://cdn.test/cover.png' });
});

describe('submitting the video form', () => {
  it('names what is missing and sends nothing', async () => {
    mount(blankVideoValues());
    submit();
    expect(await screen.findByText('Give the video a title.')).toBeInTheDocument();
    expect(screen.getByText('Pick the console this video is for.')).toBeInTheDocument();
    expect(screen.getByText('Upload the video file.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the filled form with the uploaded video, and no captions when none were chosen', async () => {
    mount();
    type(/^Title/, 'CRM basics');
    pick('upload-video', VIDEO);
    expect(await screen.findByText('Uploaded, length 2:05, 4 MB')).toBeInTheDocument();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const [values, captions] = onSubmit.mock.calls[0];
    expect(values).toMatchObject({ title: 'CRM basics', portal: 'crm', video_url: 'https://cdn.test/lesson.mp4', duration_sec: 125, size_bytes: 4 * MB, status: 'DRAFT', language: 'en', sort_order: 0, chapters: [] });
    expect(captions).toBeNull();
  });

  it('sends the captions that were chosen along with the form', async () => {
    mount(toVideoValues(videoRow('v1')));
    pick('upload-captions', CAPTIONS);
    expect(await screen.findByText('en.vtt: 1 caption line ready')).toBeInTheDocument();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][1]).toEqual({ fileName: 'en.vtt', cues: [{ start_ms: 1000, end_ms: 3000, text: 'Hello' }] });
  });

  it('shows what the server said about an earlier attempt', () => {
    mount(blankVideoValues(), "We couldn't save the video.");
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't save the video.");
  });
});

describe('what a field says when its rule is broken', () => {
  it('puts the reason on the chapter that starts before the one above it', async () => {
    const chapters = [
      { start_sec: 40, title: 'Intro' },
      { start_sec: 10, title: 'Setup' },
    ];
    mount(toVideoValues(videoRow('v1', { chapters })));
    submit();
    expect(await screen.findByText('Chapters must start one after another.')).toBeInTheDocument();
    expect(screen.getAllByRole('spinbutton', { name: 'Starts at (seconds)' })[1]).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('replaces the playlist hint with the reason when the name is too long', async () => {
    mount(toVideoValues(videoRow('v1', { playlist: 'p'.repeat(121) })));
    submit();
    expect(await screen.findByText('The playlist name can be at most 120 characters.')).toBeInTheDocument();
    expect(screen.queryByText('Pick a playlist, or type a new one.')).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a thumbnail link that is not https', async () => {
    mount(toVideoValues(videoRow('v1', { thumbnail_url: 'http://cdn.test/a.jpg' })));
    submit();
    expect(await screen.findByText('The thumbnail link must start with https://.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("names the captions after the video's own language", () => {
    mount(toVideoValues(videoRow('v1', { language: 'hi' })));
    expect(screen.getByText('Hindi captions (SRT or VTT)')).toBeInTheDocument();
    expect(screen.queryByText('English captions (SRT or VTT)')).not.toBeInTheDocument();
  });
});

describe('the video file', () => {
  it('keeps the form without a video when the file is refused', async () => {
    mount();
    pick('upload-video', sized('notes.pdf', 'application/pdf', 100));
    expect(await screen.findByText('The format .pdf is not allowed. Use: mp4, webm.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose video' })).toBeInTheDocument();
    expect(h.direct).not.toHaveBeenCalled();
  });

  it('starts an existing video with its file already in', () => {
    mount(toVideoValues(videoRow('v1', { duration_sec: 125, size_bytes: 4 * MB })));
    expect(screen.getByRole('button', { name: 'Replace video' })).toBeInTheDocument();
    expect(screen.getByText('Uploaded, length 2:05, 4 MB')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('textbox', { name: /^Title/ })).toHaveValue('Video v1');
  });
});

describe('the thumbnail', () => {
  it('uploads a chosen image and shows it, and can remove it again', async () => {
    mount();
    type(/^Title/, 'CRM basics');
    pick('upload-thumbnail', IMAGE);
    expect(await screen.findByRole('img', { name: 'CRM basics' })).toHaveAttribute('src', 'https://cdn.test/cover.png');
    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    await waitFor(() => expect(screen.queryByRole('img', { name: 'CRM basics' })).not.toBeInTheDocument());
  });

  it('offers a frame only after a video was picked here, and uploads the frame it takes', async () => {
    h.capture.mockResolvedValue(sized('thumbnail.jpg', 'image/jpeg', 1000));
    mount();
    expect(screen.queryByRole('button', { name: 'Use a frame of the video' })).not.toBeInTheDocument();
    pick('upload-video', VIDEO);
    fireEvent.click(await screen.findByRole('button', { name: 'Use a frame of the video' }));
    expect(await screen.findByRole('img')).toHaveAttribute('src', 'https://cdn.test/cover.png');
    expect(h.capture).toHaveBeenCalledWith(VIDEO, 10, 'thumbnail.jpg');
  });

  it('says so, and keeps the thumbnail empty, when no frame can be taken', async () => {
    h.capture.mockResolvedValue(null);
    mount();
    pick('upload-video', VIDEO);
    fireEvent.click(await screen.findByRole('button', { name: 'Use a frame of the video' }));
    expect(await screen.findByText("We couldn't take a frame from this video.")).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('the playlist suggestions', () => {
  it('come from the videos of the console the form is for', async () => {
    const sent = mount();
    await waitFor(() => expect(sentNamed(sent, 'LearningPortalVideos')[0]?.variables.portal).toBe('crm'));
    await waitFor(() => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Playlist' }), { key: 'ArrowDown' });
      expect(screen.getAllByRole('option').map((option) => option.textContent).sort()).toEqual(['Advanced', 'Basics']);
    });
  });
});
