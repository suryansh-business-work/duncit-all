import { act, renderHook } from '@testing-library/react-native';

import { createLivePublisher, type LiveDemand, type LiveLink } from '../livePublisher';
import { NO_DEMAND, useLiveDemand, useLivePublisher } from '../useLivePublisher';
import { useLiveTap } from '../useLiveTap';

jest.mock('../livePublisher', () => ({ createLivePublisher: jest.fn() }));
jest.mock('react-native-worklets', () => ({
  createSynchronizable: (first: number) => {
    let value = first;
    return { getDirty: () => value, setBlocking: (next: number) => (value = next) };
  },
}));

const create = jest.mocked(createLivePublisher);
const remove = jest.fn();
const publisher = { add: jest.fn(() => remove), picture: jest.fn(), stop: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  create.mockReturnValue(publisher);
});

describe('useLivePublisher', () => {
  it('is connected only while a camera runs, and says how it can be watched', () => {
    const { result, rerender } = renderHook(
      ({ active }: { active: boolean }) => useLivePublisher('token', active),
      { initialProps: { active: false } },
    );
    expect(result.current).toEqual({ publisher: null, link: 'none' });
    expect(create).not.toHaveBeenCalled();

    rerender({ active: true });
    expect(create).toHaveBeenCalledWith('token', expect.any(Function));
    const onLink = create.mock.calls[0]![1] as (link: LiveLink) => void;
    act(() => onLink('lan'));
    expect(result.current).toEqual({ publisher, link: 'lan' });

    rerender({ active: false });
    expect(publisher.stop).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ publisher: null, link: 'none' });
  });
});

describe('useLiveDemand', () => {
  it('offers the camera and follows what watching asks of it, until it is taken off', () => {
    const { result, rerender } = renderHook(
      ({ live }: { live: typeof publisher | null }) => useLiveDemand(live, 'c1'),
      { initialProps: { live: publisher as typeof publisher | null } },
    );
    expect(publisher.add).toHaveBeenCalledWith('c1', expect.any(Function));
    const [, tell] = publisher.add.mock.calls[0] as unknown as [string, (d: LiveDemand) => void];
    act(() => tell({ watching: 1, fps: 8 }));
    expect(result.current).toEqual({ watching: 1, fps: 8 });
    rerender({ live: null });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual(NO_DEMAND);
  });
});

describe('useLiveTap', () => {
  it('tells the frame thread how many pictures are needed and passes each one on', () => {
    const { result, rerender } = renderHook(
      ({ fps }: { fps: number }) => useLiveTap(publisher, 'c1', { watching: 1, fps }),
      { initialProps: { fps: 8 } },
    );
    expect(result.current.wanted.getDirty()).toBe(8);
    expect(result.current.last.getDirty()).toBe(0);
    result.current.send(Uint8Array.from([9, 8]).buffer);
    expect(publisher.picture).toHaveBeenCalledWith('c1', Uint8Array.from([9, 8]));
    const tap = result.current;
    rerender({ fps: 0 });
    expect(tap.wanted.getDirty()).toBe(0);
    // The same tap: the camera's output is not made again when somebody starts or stops watching.
    expect(result.current).toBe(tap);
  });

  it('drops a late picture once the camera is no longer offered', () => {
    const { result } = renderHook(() => useLiveTap(null, 'c1', NO_DEMAND));
    expect(() => result.current.send(new ArrayBuffer(1))).not.toThrow();
    expect(publisher.picture).not.toHaveBeenCalled();
  });
});
