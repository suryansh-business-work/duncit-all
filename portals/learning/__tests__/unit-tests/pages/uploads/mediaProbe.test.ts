import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureVideoFrame, frameTime, readVideoDuration, type CanvasLike, type MediaFactory, type VideoElementLike } from '../../../../src/pages/uploads/mediaProbe';

/** How a pretend video behaves once its source is set. */
interface Script {
  duration?: number;
  /** Fails to load at all. */
  loadError?: boolean;
  /** Fails while seeking. */
  seekError?: boolean;
}

function fakeVideo(script: Script) {
  const removed: string[] = [];
  let source = '';
  const video: VideoElementLike & { seekedTo: number | null } = {
    duration: script.duration ?? 12.4,
    videoWidth: 640,
    videoHeight: 360,
    preload: 'none',
    currentTime: 0,
    removeAttribute: (name: string) => {
      removed.push(name);
    },
    onloadedmetadata: null,
    onseeked: null,
    onerror: null,
    seekedTo: null,
    get src() {
      return source;
    },
    set src(value: string) {
      source = value;
      queueMicrotask(() => (script.loadError ? video.onerror?.(new Event('error')) : video.onloadedmetadata?.(new Event('loadedmetadata'))));
    },
  };
  // Seeking answers on the next tick, like a real element.
  let time = 0;
  Object.defineProperty(video, 'currentTime', {
    get: () => time,
    set: (value: number) => {
      time = value;
      video.seekedTo = value;
      queueMicrotask(() => (script.seekError ? video.onerror?.(new Event('error')) : video.onseeked?.(new Event('seeked'))));
    },
  });
  return { video, removed };
}

function fakeCanvas(options: { context?: boolean; blob?: Blob | null } = {}) {
  const drawn: number[][] = [];
  const canvas: CanvasLike = {
    width: 0,
    height: 0,
    getContext: () => (options.context === false ? null : { drawImage: (_source, x, y, w, h) => void drawn.push([x, y, w, h]) }),
    toBlob: (callback) => callback(options.blob === undefined ? new Blob(['jpeg'], { type: 'image/jpeg' }) : options.blob),
  };
  return { canvas, drawn };
}

const factory = (video: VideoElementLike, canvas: CanvasLike): MediaFactory => ({ video: () => video, canvas: () => canvas });

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:probe');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('frameTime', () => {
  it('is a tenth of the way in', () => {
    expect(frameTime(60)).toBe(6);
  });

  it('never goes past ten seconds', () => {
    expect(frameTime(600)).toBe(10);
  });

  it('is zero for a video with no length', () => {
    expect(frameTime(0)).toBe(0);
    expect(frameTime(-5)).toBe(0);
  });
});

describe('readVideoDuration', () => {
  it('reads the length in whole seconds and lets the file go', async () => {
    const { video, removed } = fakeVideo({ duration: 12.6 });
    const seconds = await readVideoDuration(new Blob(['x']), factory(video, fakeCanvas().canvas));
    expect(seconds).toBe(13);
    expect(video.preload).toBe('metadata');
    expect(video.src).toBe('blob:probe');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:probe');
    expect(removed).toEqual(['src']);
  });

  it('is null when the browser reports no usable length', async () => {
    const { video } = fakeVideo({ duration: Number.POSITIVE_INFINITY });
    expect(await readVideoDuration(new Blob(['x']), factory(video, fakeCanvas().canvas))).toBeNull();
  });

  it('is null when the file cannot be opened, and still lets it go', async () => {
    const { video, removed } = fakeVideo({ loadError: true });
    expect(await readVideoDuration(new Blob(['x']), factory(video, fakeCanvas().canvas))).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:probe');
    expect(removed).toEqual(['src']);
  });

});

/** The default factory: real elements, driven here by the events a browser would fire. */
describe('the real elements', () => {
  const elements = () => {
    const original = document.createElement.bind(document);
    const video = original('video');
    const canvas = original('canvas');
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => (tag === 'video' ? video : tag === 'canvas' ? canvas : original(tag))) as typeof document.createElement);
    return { video };
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('reads a length from a real video element (none here: jsdom does not decode)', async () => {
    const { video } = elements();
    const pending = readVideoDuration(new Blob(['x']));
    video.dispatchEvent(new Event('loadedmetadata'));
    expect(await pending).toBeNull();
    expect(video.preload).toBe('metadata');
  });

  it('takes a frame with a real video and canvas, and is null when the canvas cannot draw', async () => {
    const { video } = elements();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(null));
    const pending = captureVideoFrame(new Blob(['x']), 2, 'a.jpg');
    video.dispatchEvent(new Event('loadedmetadata'));
    await tick();
    video.dispatchEvent(new Event('seeked'));
    expect(await pending).toBeNull();
  });
});

describe('captureVideoFrame', () => {
  it('draws the frame at the asked second and returns it as a named JPEG', async () => {
    const { video, removed } = fakeVideo({});
    const { canvas, drawn } = fakeCanvas();
    const frame = await captureVideoFrame(new Blob(['x']), 4, 'thumbnail.jpg', factory(video, canvas));
    expect(video.seekedTo).toBe(4);
    expect(canvas.width).toBe(640);
    expect(canvas.height).toBe(360);
    expect(drawn).toEqual([[0, 0, 640, 360]]);
    expect(frame).toBeInstanceOf(File);
    expect(frame?.name).toBe('thumbnail.jpg');
    expect(frame?.type).toBe('image/jpeg');
    expect(removed).toEqual(['src']);
  });

  it('is null when the video cannot be opened', async () => {
    const { video } = fakeVideo({ loadError: true });
    expect(await captureVideoFrame(new Blob(['x']), 1, 'a.jpg', factory(video, fakeCanvas().canvas))).toBeNull();
  });

  it('is null, and lets the file go, when seeking fails', async () => {
    const { video, removed } = fakeVideo({ seekError: true });
    const { canvas, drawn } = fakeCanvas();
    expect(await captureVideoFrame(new Blob(['x']), 1, 'a.jpg', factory(video, canvas))).toBeNull();
    expect(drawn).toEqual([]);
    expect(removed).toEqual(['src']);
  });

  it('is null when the canvas cannot draw', async () => {
    const { video } = fakeVideo({});
    expect(await captureVideoFrame(new Blob(['x']), 1, 'a.jpg', factory(video, fakeCanvas({ context: false }).canvas))).toBeNull();
  });

  it('is null when the canvas produces no image', async () => {
    const { video } = fakeVideo({});
    expect(await captureVideoFrame(new Blob(['x']), 1, 'a.jpg', factory(video, fakeCanvas({ blob: null }).canvas))).toBeNull();
  });
});
