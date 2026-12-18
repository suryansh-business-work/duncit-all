import { act, renderHook } from '@testing-library/react-native';
import { BatteryState, usePowerState } from 'expo-battery';
import { DEFAULT_COUNTS_CONFIG } from '@duncit/venue-vision';

import { VenueFootfallDirection } from '@/generated/graphql/graphql';

import type { DetectorOutputs } from '../model/outputs';
import { SEAL_CHECK_MS, useCountingPipeline } from '../pipeline/useCountingPipeline';
import { usePowerFps } from '../pipeline/usePowerFps';
import type { OutboxAdd } from '../sync/useOutboxSync';
import { DOOR, TABLES } from '../__fixtures__/camera';

jest.mock('expo-battery', () => ({
  BatteryState: { UNKNOWN: 0, UNPLUGGED: 1, CHARGING: 2, FULL: 3 },
  usePowerState: jest.fn(),
}));

const power = jest.mocked(usePowerState);
const NOW = Date.parse('2026-12-17T19:00:00.000Z');

const reading = (batteryLevel: number, batteryState: BatteryState, lowPowerMode = false) =>
  power.mockReturnValue({ batteryLevel, batteryState, lowPowerMode });

describe('usePowerFps', () => {
  it('keeps the saved rate while charging or full, whatever the charge', () => {
    reading(0.05, BatteryState.CHARGING);
    expect(renderHook(() => usePowerFps(15, 'entry', null)).result.current).toEqual({
      fps: 15,
      power: { batteryLevel: 0.05, charging: true, lowPowerMode: false },
    });
    reading(1, BatteryState.FULL);
    expect(renderHook(() => usePowerFps(10, 'tables', 20)).result.current.fps).toBe(10);
  });

  it('slows down on a low unplugged battery or power saving, a door never under 10 fps', () => {
    reading(0.15, BatteryState.UNPLUGGED);
    expect(renderHook(() => usePowerFps(15, 'entry', null)).result.current.fps).toBe(10);
    expect(renderHook(() => usePowerFps(10, 'tables', null)).result.current.fps).toBe(5);
    reading(0.05, BatteryState.UNPLUGGED);
    expect(renderHook(() => usePowerFps(15, 'entry', null)).result.current.fps).toBe(10);
    reading(0.8, BatteryState.UNPLUGGED, true);
    expect(renderHook(() => usePowerFps(15, 'entry', null)).result.current).toMatchObject({
      fps: 10,
      power: { lowPowerMode: true, charging: false },
    });
  });

  it('runs at the saved rate when the charge is unknown and the model keeps up', () => {
    reading(-1, BatteryState.UNKNOWN);
    expect(renderHook(() => usePowerFps(10, 'entry', 30)).result.current.fps).toBe(10);
  });
});

/** One person at the door, a box 0.1 wide and 0.2 tall with the feet at `feetY` (ymin, xmin, ymax, xmax). */
const personAt = (feetY: number): DetectorOutputs => ({
  boxes: [feetY - 0.2, 0.45, feetY, 0.55],
  classes: [0],
  scores: [0.9],
  count: 1,
});
/** A guest seated at table T1 (top-left quarter of the picture). */
const seatedAtT1: DetectorOutputs = {
  boxes: [0.1, 0.1, 0.4, 0.3],
  classes: [0],
  scores: [0.9],
  count: 1,
};
const nobody: DetectorOutputs = { boxes: [], classes: [], scores: [], count: 0 };

const sent = (add: jest.Mock) => add.mock.calls.map((call) => call[0] as OutboxAdd);

describe('useCountingPipeline', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());

  it('counts a person walking in through the door and shows them', () => {
    const add = jest.fn();
    const { result } = renderHook(() => useCountingPipeline(DOOR, 10, true, add));
    expect(result.current.view).toMatchObject({
      running: false,
      avgMs: null,
      totals: { in: 0, out: 0, insideNow: 0 },
    });
    act(() => {
      for (let step = 0; step <= 12; step++)
        result.current.deliver(
          personAt(0.3 + (0.5 * step) / 12),
          NOW + 100 * (step + 1),
          step === 0 ? 40 : 50,
        );
    });
    expect(result.current.view.totals).toEqual({ in: 1, out: 0, insideNow: 1 });
    expect(result.current.view.running).toBe(true);
    expect(result.current.view.tracks).toHaveLength(1);
    // A running average: 40 first, then each 50 ms frame pulls it a fifth of the way.
    expect(result.current.view.avgMs).toBeCloseTo(50 - 10 * 0.8 ** 12, 6);
    expect(add).not.toHaveBeenCalled();
  });

  it('hands a closed door batch to the outbox once it is a minute old, with the silence before it as a stream gap', () => {
    const add = jest.fn();
    const { result } = renderHook(() => useCountingPipeline(DOOR, 10, true, add));
    act(() => {
      for (let step = 0; step <= 12; step++)
        result.current.deliver(personAt(0.3 + (0.5 * step) / 12), NOW + 100 * (step + 1), 50);
    });
    act(() => result.current.deliver(nobody, NOW + DEFAULT_COUNTS_CONFIG.maxBatchMs + 1000, 50));
    const [batch] = sent(add);
    expect(batch?.footfall).toHaveLength(1);
    expect(batch?.footfall?.[0]?.events.map((event) => event.direction)).toEqual([
      VenueFootfallDirection.In,
    ]);
    expect(batch?.footfall?.[0]?.batchId).toMatch(new RegExp(`^c1-${NOW.toString(36)}_`));
    // No frame came for a minute after the walk: the camera saw nothing then.
    expect(batch?.gaps).toEqual([
      {
        from: new Date(NOW + 1300).toISOString(),
        to: new Date(NOW + DEFAULT_COUNTS_CONFIG.maxBatchMs + 1000).toISOString(),
      },
    ]);
  });

  it('closes a batch on its own every few seconds even with no frames, and the last one on leaving', () => {
    const add = jest.fn();
    const { unmount } = renderHook(() => useCountingPipeline(DOOR, 10, true, add));
    act(() => jest.advanceTimersByTime(SEAL_CHECK_MS));
    expect(add).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(DEFAULT_COUNTS_CONFIG.maxBatchMs));
    expect(add).toHaveBeenCalledTimes(1);
    // An empty batch only proves the phone was live: nothing goes to the server for it.
    expect(sent(add)[0]).toEqual({ footfall: [], gaps: [] });
    unmount();
    expect(add).toHaveBeenCalledTimes(2);
  });

  it('counts nothing while it may not count, and reports that stretch as a pause, not a gap', () => {
    const add = jest.fn();
    const { result, rerender, unmount } = renderHook(
      ({ counting }: { counting: boolean }) => useCountingPipeline(DOOR, 10, counting, add),
      {
        initialProps: { counting: false },
      },
    );
    act(() => result.current.deliver(personAt(0.5), NOW + 100, 50));
    expect(result.current.view.running).toBe(false);
    act(() => jest.advanceTimersByTime(10_000));
    rerender({ counting: true });
    act(() => result.current.deliver(personAt(0.5), NOW + 10_100, 50));
    expect(result.current.view.running).toBe(true);
    unmount();
    expect(sent(add).at(-1)?.gaps).toEqual([]);
  });

  it('tells the outbox when a table is taken, after the strictest table stay of 30 s, and shows it', () => {
    const add = jest.fn();
    const { result } = renderHook(() => useCountingPipeline(TABLES, 5, true, add));
    act(() => {
      for (let frame = 1; frame <= 160; frame++)
        result.current.deliver(seatedAtT1, NOW + 200 * frame, 60);
    });
    expect(result.current.view.occupied).toEqual(['t1']);
    const occupancy = sent(add).flatMap((items) => items.occupancy ?? []);
    expect(occupancy).toEqual([{ table_id: 't1', occupied: true, at: expect.any(String) }]);
    expect(Date.parse(occupancy[0]?.at ?? '') - NOW).toBeGreaterThanOrEqual(30_000);
  });
});
