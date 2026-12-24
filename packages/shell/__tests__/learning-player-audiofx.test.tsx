/**
 * Volume above 100 % and the sound filters: one Web Audio graph per `<video>`,
 * built only when a setting needs it. A video from another origin is reloaded
 * once, in place, with CORS first; a refusal puts it back as it was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { DEFAULT_AUDIO, type AudioSettings } from '../src/learning-player/learningAudio';
import { useLearningAudioFx } from '../src/learning-player/useLearningAudioFx';
import { setReadOnly } from './helpers/learningApollo';
import { defineProp, dispatch, present, quietLogs } from './helpers/learningHooks';

const node = () => ({
  connect: vi.fn(),
  type: '',
  frequency: { value: 0 },
  gain: { value: 0 },
  Q: { value: 0 },
  threshold: { value: 0 },
  knee: { value: 0 },
  ratio: { value: 0 },
  attack: { value: 0 },
  release: { value: 0 },
  channelCount: 2,
});

/** The Web Audio calls the graph makes, with the nodes it asks for kept to read back. */
class FakeAudioContext {
  static made: FakeAudioContext[] = [];
  state = 'suspended';
  destination = node();
  compressor = node();
  filters: ReturnType<typeof node>[] = [];
  gains: ReturnType<typeof node>[] = [];
  source: unknown = null;
  resume = vi.fn(() => Promise.resolve());

  constructor() {
    FakeAudioContext.made.push(this);
  }

  createBiquadFilter() {
    const filter = node();
    this.filters.push(filter);
    return filter;
  }

  createGain() {
    const gain = node();
    this.gains.push(gain);
    return gain;
  }

  createDynamicsCompressor() {
    return this.compressor;
  }

  createMediaElementSource(video: HTMLMediaElement) {
    this.source = video;
    return node();
  }
}

type Args = Parameters<typeof useLearningAudioFx>[0];

const BASS: AudioSettings = { ...DEFAULT_AUDIO, bass: true };
const SAME_ORIGIN = '/media/learning.mp4';
const OTHER_ORIGIN = 'https://cdn.test/learning.mp4';

const mount = (src: string, over: Partial<Args> = {}, prepare: (video: HTMLVideoElement) => void = () => undefined) => {
  const video = document.createElement('video');
  video.src = src;
  prepare(video);
  const args: Args = { videoRef: { current: video }, settings: DEFAULT_AUDIO, volume: 1, keepPlace: vi.fn(), onUnavailable: vi.fn(), ...over };
  const view = renderHook((props: Args) => useLearningAudioFx(props), { initialProps: args });
  return { video, args, ...view };
};

const context = () => present(FakeAudioContext.made[0]);

beforeEach(() => {
  FakeAudioContext.made = [];
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useLearningAudioFx — when a graph is built', () => {
  it('builds nothing for neutral sound, and builds the graph the moment a setting needs it', () => {
    const { rerender, args } = mount(SAME_ORIGIN);
    expect(FakeAudioContext.made).toHaveLength(0);

    rerender({ ...args, settings: BASS });

    expect(FakeAudioContext.made).toHaveLength(1);
  });

  it('builds it for a volume boost alone', () => {
    mount(SAME_ORIGIN, { volume: 2 });
    expect(FakeAudioContext.made).toHaveLength(1);
  });

  it('does nothing before a <video> is on the page', () => {
    const onUnavailable = vi.fn();
    mount(SAME_ORIGIN, { videoRef: { current: null }, settings: BASS, onUnavailable });

    expect(FakeAudioContext.made).toHaveLength(0);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('is unavailable, once, where the browser has no Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    const onUnavailable = vi.fn();

    const { result, rerender, args } = mount(SAME_ORIGIN, { settings: BASS, onUnavailable });
    rerender({ ...args, volume: 2 });

    expect(result.current.problem).toBe('unsupported');
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(onUnavailable).toHaveBeenCalledWith('unsupported');
  });

  it('uses the prefixed AudioContext of an older Safari', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', FakeAudioContext);

    const { result } = mount(SAME_ORIGIN, { settings: BASS });

    expect(FakeAudioContext.made).toHaveLength(1);
    expect(result.current.problem).toBeNull();
  });

  it('logs a graph the browser refuses to build, marks the filters unavailable, and does not try again', () => {
    class BrokenContext {
      constructor() {
        throw new Error('Audio device busy');
      }
    }
    vi.stubGlobal('AudioContext', BrokenContext);
    const { warn } = quietLogs();
    const onUnavailable = vi.fn();

    const { result, rerender, args } = mount(SAME_ORIGIN, { settings: BASS, onUnavailable });
    rerender({ ...args, volume: 3 });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('LearningPage', 'audioGraph', { message: 'Audio device busy' });
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(onUnavailable).toHaveBeenCalledWith('unsupported');
    expect(result.current.problem).toBe('unsupported');
  });
});

describe('useLearningAudioFx — the graph', () => {
  it('tunes the graph to the settings and the volume, and retunes it without a second graph', () => {
    const { video, rerender, args } = mount(SAME_ORIGIN, { settings: BASS, volume: 2.5 });
    const first = context();

    expect(first.source).toBe(video);
    expect(first.gains[1]?.gain.value).toBe(2.5);
    expect(first.filters[2]?.gain.value).toBe(6);
    expect(first.gains[0]?.channelCount).toBe(2);

    rerender({ ...args, settings: { ...BASS, mono: true, night: true, lowCut: 100 }, volume: 1.5 });

    expect(FakeAudioContext.made).toHaveLength(1);
    expect(first.gains[1]?.gain.value).toBe(1.5);
    expect(first.gains[0]?.channelCount).toBe(1);
    expect(first.compressor.threshold.value).toBe(-50);
    expect(first.filters[0]?.frequency.value).toBe(100);
  });

  it('keeps tuning the graph back to flat once the settings are neutral again', () => {
    const { rerender, args } = mount(SAME_ORIGIN, { settings: BASS, volume: 2 });

    rerender({ ...args, settings: DEFAULT_AUDIO, volume: 1 });

    expect(context().gains[1]?.gain.value).toBe(1);
    expect(context().filters[2]?.gain.value).toBe(0);
  });

  it('wakes a suspended context when the video plays, and leaves a running one alone', () => {
    const { video, unmount } = mount(SAME_ORIGIN, { settings: BASS });
    expect(context().resume).toHaveBeenCalledTimes(1);

    dispatch(video, 'play');
    expect(context().resume).toHaveBeenCalledTimes(2);

    context().state = 'running';
    dispatch(video, 'play');
    expect(context().resume).toHaveBeenCalledTimes(2);

    context().state = 'suspended';
    unmount();
    dispatch(video, 'play');
    expect(context().resume).toHaveBeenCalledTimes(2);
  });

  it('logs a context the browser will not wake yet, and carries on', async () => {
    class StuckContext extends FakeAudioContext {
      resume = vi.fn(() => Promise.reject(new Error('Needs a gesture')));
    }
    vi.stubGlobal('AudioContext', StuckContext);
    const { debug } = quietLogs();

    mount(SAME_ORIGIN, { settings: BASS });

    await vi.waitFor(() => expect(debug).toHaveBeenCalledWith('LearningPage', 'audioResume', { message: 'Needs a gesture' }));
  });
});

describe('useLearningAudioFx — a video from another origin', () => {
  const playingAt42 = (video: HTMLVideoElement) => {
    video.currentTime = 42;
    setReadOnly(video, 'paused', false);
  };

  it('reloads it once with CORS, keeping its place, and builds the graph when it has loaded', () => {
    const keepPlace = vi.fn();
    const onUnavailable = vi.fn();
    const { video, result, rerender, args } = mount(OTHER_ORIGIN, { settings: BASS, keepPlace, onUnavailable }, playingAt42);

    expect(video.crossOrigin).toBe('anonymous');
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(1);
    expect(keepPlace).toHaveBeenCalledWith(42, true);
    expect(FakeAudioContext.made).toHaveLength(0);

    // Another setting while the reload is in flight does not start a second one.
    rerender({ ...args, volume: 3 });
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(1);

    act(() => {
      dispatch(video, 'loadedmetadata');
    });

    expect(FakeAudioContext.made).toHaveLength(1);
    expect(context().gains[1]?.gain.value).toBe(3);
    expect(keepPlace).toHaveBeenCalledTimes(1);
    expect(onUnavailable).not.toHaveBeenCalled();
    expect(result.current.problem).toBeNull();
  });

  it('puts the video back as it was, and marks the filters unavailable, when the host refuses CORS', () => {
    const keepPlace = vi.fn();
    const onUnavailable = vi.fn();
    const { video, result, rerender, args } = mount(OTHER_ORIGIN, { settings: BASS, keepPlace, onUnavailable }, playingAt42);

    act(() => {
      dispatch(video, 'error');
    });

    expect(video.crossOrigin).toBeNull();
    expect(keepPlace).toHaveBeenCalledTimes(2);
    expect(keepPlace).toHaveBeenLastCalledWith(42, true);
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(2);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(onUnavailable).toHaveBeenCalledWith('cors');
    expect(result.current.problem).toBe('cors');

    // Nothing is tried again, and the reload's listeners are gone.
    rerender({ ...args, volume: 2 });
    act(() => {
      dispatch(video, 'loadedmetadata');
    });
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(2);
    expect(FakeAudioContext.made).toHaveLength(0);
  });

  it('builds at once for a video that was already fetched with CORS', () => {
    mount(OTHER_ORIGIN, { settings: BASS }, (video) => {
      video.crossOrigin = 'anonymous';
    });

    expect(FakeAudioContext.made).toHaveLength(1);
    expect(HTMLMediaElement.prototype.load).not.toHaveBeenCalled();
  });

  it('judges the file that is playing, not the one that was asked for', () => {
    mount(OTHER_ORIGIN, { settings: BASS }, (video) => defineProp(video, 'currentSrc', SAME_ORIGIN));

    expect(FakeAudioContext.made).toHaveLength(1);
    expect(HTMLMediaElement.prototype.load).not.toHaveBeenCalled();
  });

  it('treats an address it cannot read as another origin', () => {
    mount(SAME_ORIGIN, { settings: BASS }, (video) => defineProp(video, 'currentSrc', 'http://['));

    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(1);
    expect(FakeAudioContext.made).toHaveLength(0);
  });
});
