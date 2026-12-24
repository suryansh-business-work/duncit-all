import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { LEARNING_PORTAL_LOGGER } from '../../../../src/lib/learning';
import { useThumbnail } from '../../../../src/pages/uploads/upload-dialog/useThumbnail';
import { useVideoFile } from '../../../../src/pages/uploads/upload-dialog/useVideoFile';

const MB = 1024 * 1024;
const h = vi.hoisted(() => ({
  caps: { maxVideoBytes: 100 * 1024 * 1024, maxImageBytes: 5 * 1024 * 1024, allowedVideoFormats: ['mp4', 'webm'] },
  direct: vi.fn(),
  uploadImage: vi.fn(),
  readDuration: vi.fn(),
  capture: vi.fn(),
}));

vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), useApolloClient: () => ({ id: 'client' }) }));
vi.mock('@duncit/media-picker', () => ({ useUploadCaps: () => h.caps, directUploadToImagekit: h.direct, uploadImageToImagekit: h.uploadImage }));
vi.mock('../../../../src/pages/uploads/mediaProbe', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../src/pages/uploads/mediaProbe')>()),
  readVideoDuration: h.readDuration,
  captureVideoFrame: h.capture,
}));

/** A file of the given kind whose reported size is `size`, without allocating it. */
const sized = (name: string, type: string, size: number) => Object.defineProperty(new File(['x'], name, { type }), 'size', { value: size });
const video = (name = 'lesson.mp4', type = 'video/mp4', size = 4 * MB) => sized(name, type, size);
const image = (type = 'image/png', size = MB) => sized('cover.png', type, size);
const warn = vi.spyOn(LEARNING_PORTAL_LOGGER, 'warn');

beforeEach(() => {
  vi.clearAllMocks();
  warn.mockImplementation(() => undefined);
  h.readDuration.mockResolvedValue(125);
  h.direct.mockResolvedValue('https://cdn.test/lesson.mp4');
  h.uploadImage.mockResolvedValue({ url: 'https://cdn.test/cover.png' });
});

describe('picking a video file', () => {
  it('hints at the formats and the size the admin allows', () => {
    const { result } = renderHook(() => useVideoFile());
    expect(result.current.hint).toBe('mp4, webm, up to 100 MB.');
    expect(result.current.stage).toBe('idle');
  });

  it('reads the length, streams the file to storage with progress and hands back where it is', async () => {
    h.direct.mockImplementation(async (_client, _file, _folder, onProgress: (pct: number) => void) => {
      onProgress(40);
      return 'https://cdn.test/lesson.mp4';
    });
    const { result } = renderHook(() => useVideoFile());
    const file = video();
    let uploaded: Awaited<ReturnType<typeof result.current.pick>> = null;
    await act(async () => {
      uploaded = await result.current.pick(file);
    });
    expect(uploaded).toEqual({ url: 'https://cdn.test/lesson.mp4', durationSec: 125, sizeBytes: 4 * MB, file });
    expect(h.readDuration).toHaveBeenCalledWith(file);
    expect(h.direct).toHaveBeenCalledWith({ id: 'client' }, file, '/support/tutorials', expect.any(Function), 'PORTALS');
    expect(result.current.pct).toBe(40);
    expect(result.current.stage).toBe('idle');
    expect(result.current.error).toBeNull();
  });

  it('goes through reading and uploading on the way', async () => {
    let finishRead: (seconds: number) => void = () => undefined;
    let finishUpload: (url: string) => void = () => undefined;
    h.readDuration.mockReturnValue(new Promise<number>((resolve) => (finishRead = resolve)));
    h.direct.mockReturnValue(new Promise<string>((resolve) => (finishUpload = resolve)));
    const { result } = renderHook(() => useVideoFile());
    let picking: Promise<unknown> = Promise.resolve();
    act(() => {
      picking = result.current.pick(video());
    });
    expect(result.current.stage).toBe('reading');
    await act(async () => finishRead(60));
    await waitFor(() => expect(result.current.stage).toBe('uploading'));
    await act(async () => {
      finishUpload('https://cdn.test/a.mp4');
      await picking;
    });
    expect(result.current.stage).toBe('idle');
  });

  it('refuses a file the admin did not allow, before reading it', async () => {
    const { result } = renderHook(() => useVideoFile());
    let uploaded: unknown = 'unset';
    await act(async () => {
      uploaded = await result.current.pick(video('notes.pdf', 'application/pdf'));
    });
    expect(uploaded).toBeNull();
    expect(result.current.error).toBe('The format .pdf is not allowed. Use: mp4, webm.');
    expect(h.readDuration).not.toHaveBeenCalled();
    expect(h.direct).not.toHaveBeenCalled();
  });

  it('says a video the browser cannot read is not usable, and uploads nothing', async () => {
    h.readDuration.mockResolvedValue(null);
    const { result } = renderHook(() => useVideoFile());
    let uploaded: unknown = 'unset';
    await act(async () => {
      uploaded = await result.current.pick(video());
    });
    expect(uploaded).toBeNull();
    expect(result.current.error).toContain("length could not be read");
    expect(h.direct).not.toHaveBeenCalled();
    expect(result.current.stage).toBe('idle');
  });

  it('says the upload failed, and logs why, when storage refuses it', async () => {
    h.direct.mockRejectedValue(new Error('storage down'));
    const { result } = renderHook(() => useVideoFile());
    let uploaded: unknown = 'unset';
    await act(async () => {
      uploaded = await result.current.pick(video());
    });
    expect(uploaded).toBeNull();
    expect(result.current.error).toBe('The upload failed. Try again.');
    expect(warn).toHaveBeenCalledWith('LearningUploads', 'videoUpload', { message: 'storage down' });
    expect(result.current.stage).toBe('idle');
  });

  it('forgets an earlier problem when another file is picked', async () => {
    const { result } = renderHook(() => useVideoFile());
    await act(async () => void (await result.current.pick(video('notes.pdf', 'application/pdf'))));
    expect(result.current.error).not.toBeNull();
    await act(async () => void (await result.current.pick(video())));
    expect(result.current.error).toBeNull();
  });
});

describe('the thumbnail', () => {
  it('uploads a picked image into the same folder and hands back its link', async () => {
    const { result } = renderHook(() => useThumbnail());
    const file = image();
    let url: string | null = null;
    await act(async () => {
      url = await result.current.upload(file);
    });
    expect(url).toBe('https://cdn.test/cover.png');
    expect(h.uploadImage).toHaveBeenCalledWith({ id: 'client' }, file, { folder: '/support/tutorials', surface: 'PORTALS' });
    expect(result.current.uploading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('refuses something that is not an image, and an image over the limit', async () => {
    const { result } = renderHook(() => useThumbnail());
    await act(async () => void (await result.current.upload(image('application/pdf'))));
    expect(result.current.error).toBe('Choose an image file of at most 5 MB.');
    await act(async () => void (await result.current.upload(image('image/png', 6 * MB))));
    expect(result.current.error).toBe('Choose an image file of at most 5 MB.');
    expect(h.uploadImage).not.toHaveBeenCalled();
  });

  it('says the upload failed, and logs why', async () => {
    h.uploadImage.mockRejectedValue(new Error('no space'));
    const { result } = renderHook(() => useThumbnail());
    let url: string | null = 'unset';
    await act(async () => {
      url = await result.current.upload(image());
    });
    expect(url).toBeNull();
    expect(result.current.error).toBe('The thumbnail upload failed. Try again.');
    expect(warn).toHaveBeenCalledWith('LearningUploads', 'thumbnailUpload', { message: 'no space' });
  });

  it('takes a frame a tenth of the way into the video and uploads it as the thumbnail', async () => {
    const frame = image('image/jpeg');
    h.capture.mockResolvedValue(frame);
    const { result } = renderHook(() => useThumbnail());
    const source = new Blob(['video']);
    let url: string | null = null;
    await act(async () => {
      url = await result.current.fromVideo(source, 60);
    });
    expect(h.capture).toHaveBeenCalledWith(source, 6, 'thumbnail.jpg');
    expect(h.uploadImage).toHaveBeenCalledWith({ id: 'client' }, frame, expect.any(Object));
    expect(url).toBe('https://cdn.test/cover.png');
  });

  it('says it could not take a frame when the browser cannot draw one', async () => {
    h.capture.mockResolvedValue(null);
    const { result } = renderHook(() => useThumbnail());
    let url: string | null = 'unset';
    await act(async () => {
      url = await result.current.fromVideo(new Blob(['video']), 60);
    });
    expect(url).toBeNull();
    expect(result.current.error).toBe("We couldn't take a frame from this video.");
    expect(h.uploadImage).not.toHaveBeenCalled();
    expect(result.current.uploading).toBe(false);
  });
});
