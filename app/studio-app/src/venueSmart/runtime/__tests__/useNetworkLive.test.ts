import { act, renderHook } from '@testing-library/react-native';

import type { LiveDemand } from '../../live/livePublisher';
import { useNetworkLive } from '../network/useNetworkLive';
import { fakeRtspFrames } from '../__fixtures__/rtspFrames';

const JPEG = Uint8Array.from([1, 2, 3]);
let tell: (demand: LiveDemand) => void = () => undefined;
const remove = jest.fn();
const publisher = {
  add: jest.fn((_id: string, onDemand: (demand: LiveDemand) => void) => {
    tell = onDemand;
    return remove;
  }),
  picture: jest.fn(),
  stop: jest.fn(),
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

const run = () => {
  const frames = fakeRtspFrames();
  frames.readJpeg.mockReturnValue(JPEG);
  const hook = renderHook(
    ({ streaming }: { streaming: boolean }) => useNetworkLive(frames, publisher, 'n1', streaming),
    { initialProps: { streaming: true } },
  );
  return { ...hook, frames };
};

describe('useNetworkLive', () => {
  it('hands on the camera’s newest picture as often as it is needed, and none while nobody watches', () => {
    const { result, frames } = run();
    expect(publisher.add).toHaveBeenCalledWith('n1', expect.any(Function));
    jest.advanceTimersByTime(2_000);
    expect(frames.readJpeg).not.toHaveBeenCalled();
    expect(result.current).toBe(false);

    act(() => tell({ watching: 1, fps: 4 }));
    expect(result.current).toBe(true);
    jest.advanceTimersByTime(1_000);
    expect(publisher.picture).toHaveBeenCalledTimes(4);
    expect(publisher.picture).toHaveBeenLastCalledWith('n1', JPEG);

    frames.readJpeg.mockReturnValue(null);
    jest.advanceTimersByTime(1_000);
    expect(publisher.picture).toHaveBeenCalledTimes(4);

    act(() => tell({ watching: 0, fps: 0 }));
    frames.readJpeg.mockClear();
    jest.advanceTimersByTime(1_000);
    expect(frames.readJpeg).not.toHaveBeenCalled();
  });

  it('is not offered while the camera sends no pictures', () => {
    const { rerender, result } = run();
    act(() => tell({ watching: 1, fps: 4 }));
    rerender({ streaming: false });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });
});
