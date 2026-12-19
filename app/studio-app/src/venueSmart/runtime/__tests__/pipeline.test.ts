import {
  createPipelineState,
  DEFAULT_ZONE_CONFIG,
  processFrame,
  type CrossingEvent,
  type RawDetectorOutputs,
} from '@duncit/venue-vision';

import { VenueCameraPurpose, VenueCountingLineSide } from '@/generated/graphql/graphql';

import {
  countsFrames,
  FALLBACK_LEASE_MS,
  leaseStateOf,
  MIN_RENEW_MS,
  renewDelay,
} from '../lease/lease';
import {
  cameraKindOf,
  countingLineOf,
  isReadyToCount,
  pipelineConfigOf,
  startFps,
} from '../pipeline/cameraConfig';
import { canRetry, countingStatusOf, type StatusInput } from '../pipeline/countingStatus';
import { averageMs, runningFps, thermalOf } from '../pipeline/fpsPolicy';
import { DOOR, DOOR_LINE, TABLES } from '../__fixtures__/camera';

/** One person, a box 0.1 wide and 0.2 tall whose feet are at `feetY`, as the detector reports it. */
const personAt = (feetY: number): RawDetectorOutputs => ({
  boxes: [feetY - 0.2, 0.45, feetY, 0.55],
  classes: [0],
  scores: [0.9],
  count: 1,
});

/** Walks one person from `fromY` to `toY` through the door camera, a frame every 100 ms. */
function walk(line: typeof DOOR.counting_line, fromY: number, toY: number): CrossingEvent[] {
  const camera = { ...DOOR, counting_line: line };
  const config = pipelineConfigOf(camera, 10);
  let state = createPipelineState('s', 0);
  const events: CrossingEvent[] = [];
  for (let step = 0; step <= 12; step++) {
    const feet = fromY + ((toY - fromY) * step) / 12;
    const result = processFrame(state, personAt(feet), { at: 100 * (step + 1) }, config);
    state = result.state;
    events.push(...result.crossings);
  }
  return events;
}

describe('the camera as counting reads it', () => {
  it('counts walking down across a line whose inside is drawn below it as coming in, and up as going out', () => {
    expect(walk(DOOR.counting_line, 0.3, 0.8).map((event) => event.direction)).toEqual(['in']);
    expect(walk(DOOR.counting_line, 0.8, 0.3).map((event) => event.direction)).toEqual(['out']);
  });

  it('flips with the side the editor marked as inside', () => {
    const above = { ...DOOR_LINE, in_side: VenueCountingLineSide.Left };
    expect(walk(above, 0.3, 0.8).map((event) => event.direction)).toEqual(['out']);
    expect(countingLineOf(above).insideSign).toBe(-countingLineOf(DOOR_LINE).insideSign);
  });

  it('builds a door config with the line and a table config with the strictest stay and longest vacancy', () => {
    const door = pipelineConfigOf(DOOR, 10);
    expect(door.line).not.toBeNull();
    expect(door.zones).toEqual([]);
    expect(door.zone).toEqual(DEFAULT_ZONE_CONFIG);
    const tables = pipelineConfigOf(TABLES, 5);
    expect(tables.line).toBeNull();
    expect(tables.zones.map((zone) => zone.tableId)).toEqual(['t1', 't2']);
    expect(tables.zones[0]?.polygon[2]).toEqual({ x: 0.5, y: 0.5 });
    expect(tables.zone.occupiedAfterMs).toBe(30_000);
    expect(tables.zone.vacantAfterMs).toBe(90_000);
  });

  it('keeps the vacancy at least as long as the stay, and falls back to the defaults for zero seconds', () => {
    const long = {
      ...TABLES,
      table_zones: TABLES.table_zones.map((zone) => ({
        ...zone,
        occupied_after_sec: 120,
        vacant_after_sec: 30,
      })),
    };
    expect(pipelineConfigOf(long, 5).zone.vacantAfterMs).toBe(120_000);
    const zero = {
      ...TABLES,
      table_zones: TABLES.table_zones.map((zone) => ({
        ...zone,
        occupied_after_sec: 0,
        vacant_after_sec: 0,
      })),
    };
    expect(pipelineConfigOf(zero, 5).zone.occupiedAfterMs).toBe(
      DEFAULT_ZONE_CONFIG.occupiedAfterMs,
    );
    expect(pipelineConfigOf(zero, 5).zone.vacantAfterMs).toBe(DEFAULT_ZONE_CONFIG.vacantAfterMs);
  });

  it('keeps a lost person for two seconds of frames at the rate it runs', () => {
    expect(pipelineConfigOf(DOOR, 5).tracker.bufferFrames).toBe(10);
    expect(pipelineConfigOf(DOOR, 15).tracker.bufferFrames).toBe(30);
    expect(pipelineConfigOf(DOOR, 10).tracker.trackThresh).toBe(0.5);
  });

  it('starts at the saved rate as one of the three levels, a door never under 10', () => {
    expect(cameraKindOf(DOOR)).toBe('entry');
    expect(cameraKindOf(TABLES)).toBe('tables');
    expect(startFps(DOOR)).toBe(10);
    expect(startFps({ ...DOOR, settings: { fps: 15 } })).toBe(15);
    expect(startFps({ ...DOOR, settings: { fps: 12 } })).toBe(10);
    expect(startFps({ ...DOOR, settings: { fps: 5 } })).toBe(10);
    expect(startFps(TABLES)).toBe(5);
    expect(startFps({ purpose: VenueCameraPurpose.Tables, settings: { fps: 20 } })).toBe(15);
  });

  it('is ready with a door line or at least one table', () => {
    expect(isReadyToCount(DOOR)).toBe(true);
    expect(isReadyToCount({ ...DOOR, counting_line: null })).toBe(false);
    expect(isReadyToCount(TABLES)).toBe(true);
    expect(isReadyToCount({ ...TABLES, table_zones: [] })).toBe(false);
  });
});

describe('the status word', () => {
  const base: StatusInput = {
    lease: 'held',
    permission: 'granted',
    model: 'ready',
    cameraBusy: false,
    setUp: true,
    running: true,
  };

  it('says counting only once frames go through with everything in place', () => {
    expect(countingStatusOf(base)).toBe('counting');
    expect(countingStatusOf({ ...base, running: false })).toBe('starting');
    expect(countingStatusOf({ ...base, model: 'loading' })).toBe('starting');
    expect(countingStatusOf({ ...base, permission: 'asking' })).toBe('starting');
    expect(countingStatusOf({ ...base, lease: 'claiming' })).toBe('counting');
    expect(countingStatusOf({ ...base, lease: 'retrying' })).toBe('counting');
  });

  it('puts what staff can fix first: switched off, signed out, permission, camera, set-up, model, then the lease', () => {
    const everything: StatusInput = {
      lease: 'off',
      permission: 'denied',
      model: 'failed',
      cameraBusy: true,
      setUp: false,
      running: false,
    };
    expect(countingStatusOf(everything)).toBe('off');
    expect(countingStatusOf({ ...everything, lease: 'signedOut' })).toBe('signedOut');
    expect(countingStatusOf({ ...everything, lease: 'lost' })).toBe('noPermission');
    const allowed: StatusInput = { ...everything, lease: 'lost', permission: 'granted' };
    expect(countingStatusOf(allowed)).toBe('cameraBusy');
    // The camera runs: it only needs its door line, whatever the model says.
    expect(countingStatusOf({ ...allowed, cameraBusy: false })).toBe('notSetUp');
    expect(countingStatusOf({ ...allowed, cameraBusy: false, setUp: true })).toBe('modelFailed');
    expect(countingStatusOf({ ...base, lease: 'lost' })).toBe('leaseLost');
    expect(countingStatusOf({ ...base, lease: 'paused' })).toBe('paused');
  });

  it('offers Try again where trying again can help', () => {
    expect(canRetry('cameraBusy')).toBe(true);
    expect(canRetry('leaseLost')).toBe(true);
    expect(canRetry('modelFailed')).toBe(true);
    expect(canRetry('notSetUp')).toBe(false);
    expect(canRetry('counting')).toBe(false);
    expect(canRetry('paused')).toBe(false);
  });
});

describe('how hard the phone works', () => {
  const power = (batteryLevel: number, charging = false, lowPowerMode = false) => ({
    batteryLevel,
    charging,
    lowPowerMode,
  });

  it('reads a tired battery as heat', () => {
    expect(thermalOf(power(0.05))).toBe('critical');
    expect(thermalOf(power(0.1))).toBe('critical');
    expect(thermalOf(power(0.15))).toBe('serious');
    expect(thermalOf(power(0.5))).toBe('nominal');
    expect(thermalOf(power(0.05, true))).toBe('nominal');
    expect(thermalOf(power(-1))).toBe('nominal');
    expect(thermalOf(power(0.9, true, true))).toBe('serious');
  });

  it('slows a table camera down but never a door camera under 10 fps', () => {
    expect(runningFps(15, power(0.8), null, 'entry')).toBe(15);
    expect(runningFps(15, power(0.15), null, 'entry')).toBe(10);
    expect(runningFps(15, power(0.05), null, 'entry')).toBe(10);
    expect(runningFps(10, power(0.05), null, 'tables')).toBe(5);
    // 70 ms a frame is over 80% of a 15 fps frame's 66 ms.
    expect(runningFps(15, power(0.8), 70, 'entry')).toBe(10);
    expect(runningFps(15, power(0.8), 20, 'entry')).toBe(15);
  });

  it('averages the model time with recent frames weighing more', () => {
    expect(averageMs(null, 40)).toBe(40);
    expect(averageMs(40, 90)).toBe(50);
    expect(averageMs(40, 90, 1)).toBe(90);
  });
});

describe('the counter lease', () => {
  it('renews at half of what is left, between 10 s and 60 s', () => {
    const now = Date.parse('2026-12-17T10:00:00Z');
    expect(renewDelay('2026-12-17T10:02:00Z', now)).toBe(60_000);
    expect(renewDelay('2026-12-17T10:01:00Z', now)).toBe(30_000);
    expect(renewDelay('2026-12-17T10:00:05Z', now)).toBe(MIN_RENEW_MS);
    expect(renewDelay('2026-12-17T09:59:00Z', now)).toBe(MIN_RENEW_MS);
    expect(renewDelay(null, now)).toBe(FALLBACK_LEASE_MS / 2);
    expect(renewDelay('not a time', now)).toBe(FALLBACK_LEASE_MS / 2);
  });

  it('counts frames while it holds the lease or only lost the internet', () => {
    expect(countsFrames('held')).toBe(true);
    expect(countsFrames('retrying')).toBe(true);
    expect(countsFrames('claiming')).toBe(false);
    expect(countsFrames('paused')).toBe(false);
    expect(countsFrames('lost')).toBe(false);
  });

  it('maps every failure to where the lease stands', () => {
    expect(leaseStateOf('offline')).toBe('retrying');
    expect(leaseStateOf('failed')).toBe('retrying');
    expect(leaseStateOf('leaseLost')).toBe('lost');
    expect(leaseStateOf('paused')).toBe('paused');
    expect(leaseStateOf('signedOut')).toBe('signedOut');
    expect(leaseStateOf('off')).toBe('off');
    expect(leaseStateOf('refused')).toBe('lost');
  });
});
