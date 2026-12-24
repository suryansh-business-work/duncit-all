/** Saving the frame on screen, and the box that goes full screen. */
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE } from '../src/learning-player/learning';
import { saveBlob } from '../src/learning-player/learningFiles';
import { captureFrame } from '../src/learning-player/learningSnapshot';
import { LearningStageContext, useStageContainer } from '../src/learning-player/learningStage';

vi.mock('../src/learning-player/learningFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/learning-player/learningFiles')>()),
  saveBlob: vi.fn(),
}));

/** A video as the browser reports a decoded picture; only what captureFrame reads. */
const fakeVideo = (videoWidth: number, videoHeight: number, currentTime = 0): HTMLVideoElement => ({ videoWidth, videoHeight, currentTime }) as HTMLVideoElement;

describe('captureFrame', () => {
  const realCreateElement = document.createElement.bind(document);
  const debug = vi.spyOn(LEARNING_LOGGER, 'debug');
  const createElementSpy = vi.spyOn(document, 'createElement');
  const canvasTags: string[] = [];
  const context = { drawImage: vi.fn() };
  const png = new Blob(['png'], { type: 'image/png' });
  const toBlob = vi.fn((callback: BlobCallback, _type?: string) => callback(png));
  const getContext = vi.fn((): { drawImage: typeof context.drawImage } | null => context);
  const canvas = { width: 0, height: 0, getContext, toBlob };

  beforeEach(() => {
    canvasTags.length = 0;
    canvas.width = 0;
    canvas.height = 0;
    debug.mockImplementation(() => undefined);
    createElementSpy.mockImplementation((tag: string) => {
      canvasTags.push(tag);
      return tag === 'canvas' ? (canvas as unknown as HTMLCanvasElement) : realCreateElement(tag);
    });
  });

  afterEach(() => {
    vi.mocked(saveBlob).mockReset();
    context.drawImage.mockReset();
    getContext.mockReset().mockReturnValue(context);
    toBlob.mockReset().mockImplementation((callback: BlobCallback) => callback(png));
    debug.mockReset();
    createElementSpy.mockImplementation((tag: string) => realCreateElement(tag));
    createElementSpy.mockClear();
  });

  it('saves the frame as a PNG named after the video and the time', async () => {
    const video = fakeVideo(640, 360, 65);
    await expect(captureFrame(video, 'Intro: Part 1')).resolves.toBe(true);

    expect(canvas.width).toBe(640);
    expect(canvas.height).toBe(360);
    expect(getContext).toHaveBeenCalledWith('2d');
    expect(context.drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 360);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png');
    expect(saveBlob).toHaveBeenCalledTimes(1);
    expect(saveBlob).toHaveBeenCalledWith(png, 'Intro Part 1 1-05.png');
  });

  it('writes an hour into the name as h-mm-ss', async () => {
    await captureFrame(fakeVideo(16, 9, 3700), 'Long');
    expect(saveBlob).toHaveBeenCalledWith(png, 'Long 1-01-40.png');
  });

  it('names a frame with no title or a time that is not a number safely', async () => {
    await captureFrame(fakeVideo(16, 9, Number.NaN), '');
    expect(saveBlob).toHaveBeenCalledWith(png, '0-00.png');
  });

  it.each([
    ['no width', 0, 360],
    ['no height', 640, 0],
    ['no picture at all', 0, 0],
    ['a negative size', -1, -1],
  ])('is false, and makes no canvas, for %s', async (_name, width, height) => {
    await expect(captureFrame(fakeVideo(width, height), 'T')).resolves.toBe(false);
    expect(canvasTags).not.toContain('canvas');
    expect(saveBlob).not.toHaveBeenCalled();
  });

  it('is false when the browser gives no 2D context', async () => {
    getContext.mockReturnValue(null);
    await expect(captureFrame(fakeVideo(640, 360), 'T')).resolves.toBe(false);
    expect(context.drawImage).not.toHaveBeenCalled();
    expect(saveBlob).not.toHaveBeenCalled();
  });

  it('is false when the canvas gives no picture', async () => {
    toBlob.mockImplementation((callback: BlobCallback) => callback(null));
    await expect(captureFrame(fakeVideo(640, 360), 'T')).resolves.toBe(false);
    expect(saveBlob).not.toHaveBeenCalled();
    expect(debug).not.toHaveBeenCalled();
  });

  it('is false, and logs why, when the canvas is tainted and drawing is refused', async () => {
    context.drawImage.mockImplementation(() => {
      throw new Error('SecurityError: tainted');
    });
    await expect(captureFrame(fakeVideo(640, 360), 'T')).resolves.toBe(false);
    expect(saveBlob).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'snapshot', { message: 'SecurityError: tainted' });
  });

  it('is false, and logs why, when reading the picture back is refused', async () => {
    toBlob.mockImplementation(() => {
      throw new Error('SecurityError: tainted');
    });
    await expect(captureFrame(fakeVideo(640, 360), 'T')).resolves.toBe(false);
    expect(saveBlob).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'snapshot', { message: 'SecurityError: tainted' });
  });

  it('logs only the message of anything thrown that is not an Error', async () => {
    const refusal: unknown = 'refused';
    context.drawImage.mockImplementation(() => {
      throw refusal;
    });
    await expect(captureFrame(fakeVideo(640, 360), 'T')).resolves.toBe(false);
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'snapshot', { message: 'refused' });
  });
});

describe('the stage context', () => {
  const stageWrapper = (stage: HTMLElement | null) =>
    function Stage({ children }: { children: ReactNode }) {
      return createElement(LearningStageContext.Provider, { value: stage }, children);
    };

  it('is no box until a stage provides one', () => {
    expect(renderHook(() => useStageContainer()).result.current).toBeNull();
  });

  it('is the box the nearest stage provides, for menus and dialogs to open inside', () => {
    const stage = document.createElement('div');
    expect(renderHook(() => useStageContainer(), { wrapper: stageWrapper(stage) }).result.current).toBe(stage);
  });

  it('is no box for a stage that has not got its element yet', () => {
    expect(renderHook(() => useStageContainer(), { wrapper: stageWrapper(null) }).result.current).toBeNull();
  });
});
