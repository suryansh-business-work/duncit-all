import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPOSITION_ID, remotionRenderer } from '../../src/render/remotion.ts';

const remotion = vi.hoisted(() => ({ makeCancelSignal: vi.fn(), renderMedia: vi.fn(), selectComposition: vi.fn() }));
vi.mock('@remotion/renderer', () => remotion);

const composition = { id: COMPOSITION_ID, width: 1080, height: 1920 };
const cancelSignal = vi.fn();
const cancel = vi.fn();
const config = { compositionDir: '/app/composition', renderBrowser: '/opt/headless-shell' };

interface MediaOptions {
  onProgress: (state: { progress: number }) => void;
}

const job = () => ({ props: { title: 'Launch' }, crf: 21, out: '/work/raw.mp4', onProgress: vi.fn(), abort: new AbortController() });

beforeEach(() => {
  vi.resetAllMocks();
  remotion.makeCancelSignal.mockReturnValue({ cancelSignal, cancel });
  remotion.selectComposition.mockResolvedValue(composition);
  remotion.renderMedia.mockResolvedValue(undefined);
});

describe('remotionRenderer', () => {
  it('renders the bundled composition to an H.264 file with the job’s own input', async () => {
    const { abort, ...input } = job();
    await remotionRenderer(config).render({ ...input, signal: abort.signal });
    const browser = { browserExecutable: '/opt/headless-shell', chromeMode: 'headless-shell', timeoutInMilliseconds: 120_000 };
    expect(remotion.selectComposition).toHaveBeenCalledExactlyOnceWith({ serveUrl: '/app/composition', id: 'simulator', inputProps: input.props, ...browser });
    expect(remotion.renderMedia).toHaveBeenCalledExactlyOnceWith({
      serveUrl: '/app/composition',
      composition,
      inputProps: input.props,
      codec: 'h264',
      crf: 21,
      outputLocation: '/work/raw.mp4',
      concurrency: null,
      onProgress: expect.any(Function),
      cancelSignal,
      ...browser,
    });
  });

  it('lets Remotion find a browser when none is named', async () => {
    const { abort, ...input } = job();
    await remotionRenderer({ ...config, renderBrowser: '' }).render({ ...input, signal: abort.signal });
    expect(remotion.renderMedia.mock.calls[0]?.[0]).toMatchObject({ browserExecutable: null });
  });

  it('passes on how far it is', async () => {
    remotion.renderMedia.mockImplementation(async ({ onProgress }: MediaOptions) => onProgress({ progress: 0.42 }));
    const { abort, ...input } = job();
    await remotionRenderer(config).render({ ...input, signal: abort.signal });
    expect(input.onProgress).toHaveBeenCalledExactlyOnceWith(0.42);
  });

  it('cancels Remotion when the job is, and not before', async () => {
    const { abort, ...input } = job();
    remotion.renderMedia.mockImplementation(async () => {
      expect(cancel).not.toHaveBeenCalled();
      abort.abort();
    });
    await remotionRenderer(config).render({ ...input, signal: abort.signal });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('cancels a job that was already over before it began', async () => {
    const { abort, ...input } = job();
    abort.abort();
    await remotionRenderer(config).render({ ...input, signal: abort.signal });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('fails as Remotion fails, without rendering what it could not read', async () => {
    remotion.selectComposition.mockRejectedValue(new Error('No composition'));
    const { abort, ...input } = job();
    await expect(remotionRenderer(config).render({ ...input, signal: abort.signal })).rejects.toThrow('No composition');
    expect(remotion.renderMedia).not.toHaveBeenCalled();
  });
});
