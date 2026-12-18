import { describe, expect, it } from 'vitest';
import { createTrackerState, DEFAULT_TRACKER_CONFIG, resetTracker, stepTracker, trackBox, trackerConfigForFps, trackerConfigForSensitivity } from '../src/bytetrack';
import type { TrackerConfig, TrackerState, TrackRecord } from '../src/bytetrack';
import { itemAt } from '../src/indexed';
import { kalmanInitiate } from '../src/kalman';
import type { Box, Detection, Track } from '../src/types';
import { det, personBox } from './helpers';

const config = DEFAULT_TRACKER_CONFIG;

/** Runs frames through the tracker; returns each frame's visible tracks and the final state. */
function run(frames: Detection[][], cfg: TrackerConfig = config, start: TrackerState = createTrackerState()) {
  let state = start;
  const seen: Track[][] = [];
  for (const dets of frames) {
    const step = stepTracker(state, dets, cfg);
    state = step.state;
    seen.push(step.tracks);
  }
  return { state, seen };
}

const ids = (tracks: Track[]) => tracks.map((t) => t.id);

/** A person walking right at `speed` per frame. */
const walker = (frame: number, startX: number, speed = 0.02, score = 0.9, feetY = 0.8) => det(personBox(startX + speed * frame, feetY), score);

describe('trackerConfigForFps', () => {
  it('keeps a lost person for the same 2 seconds at 5, 10 and 15 fps', () => {
    expect([5, 10, 15].map((fps) => trackerConfigForFps(fps).bufferFrames)).toEqual([10, 20, 30]);
  });

  it('takes a custom lost window and base, and never a zero buffer', () => {
    expect(trackerConfigForFps(10, 3).bufferFrames).toBe(30);
    expect(trackerConfigForFps(5, 0.01, { ...config, minHits: 3 })).toEqual({ ...config, minHits: 3, bufferFrames: 1 });
  });
});

describe('trackerConfigForSensitivity', () => {
  it('keeps the ByteTrack reference thresholds for a normal camera', () => {
    expect(trackerConfigForSensitivity('normal')).toBe(DEFAULT_TRACKER_CONFIG);
    expect(DEFAULT_TRACKER_CONFIG).toMatchObject({ trackThresh: 0.5, newTrackThresh: 0.6 });
  });

  it('lowers only the high and new-track thresholds for a high-sensitivity camera', () => {
    expect(trackerConfigForSensitivity('high')).toEqual({ ...DEFAULT_TRACKER_CONFIG, trackThresh: 0.3, newTrackThresh: 0.4 });
  });

  it('composes with the frame-rate buffer', () => {
    const cfg = trackerConfigForFps(15, 2, trackerConfigForSensitivity('high', { ...config, minHits: 3 }));
    expect(cfg).toEqual({ ...config, minHits: 3, trackThresh: 0.3, newTrackThresh: 0.4, bufferFrames: 30 });
  });

  it('starts a track from a 0.45 box only on a high-sensitivity camera', () => {
    const faint = [[], [walker(0, 0.3, 0.02, 0.45)], [walker(1, 0.3, 0.02, 0.45)]];
    expect(run(faint).seen.map(ids)).toEqual([[], [], []]);
    expect(run(faint, trackerConfigForSensitivity('high')).seen.map(ids)).toEqual([[], [], [1]]);
  });
});

describe('stepTracker', () => {
  it('confirms people seen in the very first frame at once, with ids from 1', () => {
    const { seen } = run([[walker(0, 0.2), walker(0, 0.6)]]);
    expect(ids(itemAt(seen, 0))).toEqual([1, 2]);
    expect(itemAt(itemAt(seen, 0), 0)).toMatchObject({ hits: 1, age: 1 });
  });

  it('keeps two people walking side by side on their own ids', () => {
    const frames = Array.from({ length: 20 }, (_, f) => [walker(f, 0.1), walker(f, 0.45)]);
    const { seen } = run(frames);
    for (const tracks of seen) expect(ids(tracks)).toEqual([1, 2]);
    const last = itemAt(seen, 19);
    expect((itemAt(last, 0).box.x1 + itemAt(last, 0).box.x2) / 2).toBeCloseTo(0.1 + 0.02 * 19, 1);
    expect(itemAt(last, 1)).toMatchObject({ hits: 20, age: 20 });
  });

  it('holds a newcomer as tentative until minHits frames, then gives it the next id', () => {
    const frames = [[walker(0, 0.1)], [walker(1, 0.1), walker(0, 0.6)], [walker(2, 0.1), walker(1, 0.6)]];
    const { seen, state } = run(frames);
    expect(ids(itemAt(seen, 1))).toEqual([1]);
    expect(state.tracks.find((t) => t.id === 0)).toBeUndefined();
    expect(ids(itemAt(seen, 2))).toEqual([1, 2]);
    expect(state.nextId).toBe(3);
  });

  it('keeps a newcomer tentative for longer when minHits is raised', () => {
    const frames = [0, 1, 2, 3].map((f) => (f === 0 ? [walker(0, 0.1)] : [walker(f, 0.1), walker(f - 1, 0.6)]));
    const { seen, state } = run(frames, { ...config, minHits: 3 });
    expect(seen.map(ids)).toEqual([[1], [1], [1], [1, 2]]);
    expect(state.tracks.map((t) => [t.id, t.hits])).toEqual([
      [1, 4],
      [2, 3],
    ]);
  });

  it('confirms a newcomer at once when minHits is 1', () => {
    const { seen } = run([[walker(0, 0.1)], [walker(1, 0.1), walker(0, 0.6)]], { ...config, minHits: 1 });
    expect(ids(itemAt(seen, 1))).toEqual([1, 2]);
  });

  it('never gives an id to a one-frame false positive', () => {
    const frames = [[walker(0, 0.1)], [walker(1, 0.1), det(personBox(0.7, 0.5), 0.95)], [walker(2, 0.1)], [walker(3, 0.1)]];
    const { seen, state } = run(frames);
    expect(seen.map(ids)).toEqual([[1], [1], [1], [1]]);
    expect(state.nextId).toBe(2);
    expect(state.tracks).toHaveLength(1);
  });

  it('does not start a track from a detection below newTrackThresh or a low-score one', () => {
    const frames = [[walker(0, 0.1)], [walker(1, 0.1), det(personBox(0.7, 0.8), 0.55)], [walker(2, 0.1), det(personBox(0.7, 0.8), 0.55)]];
    expect(run(frames).state.tracks).toHaveLength(1);
    const lowOnly = [[walker(0, 0.1)], [walker(1, 0.1), det(personBox(0.7, 0.8), 0.3)], [walker(2, 0.1), det(personBox(0.7, 0.8), 0.3)]];
    expect(run(lowOnly).state.tracks).toHaveLength(1);
  });

  it('keeps the id through a partial occlusion by matching the low-score boxes (ByteTrack)', () => {
    const scores = [0.9, 0.9, 0.9, 0.9, 0.3, 0.25, 0.3, 0.9, 0.9];
    const frames = scores.map((score, f) => [walker(f, 0.1, 0.02, score)]);
    const { seen, state } = run(frames);
    expect(seen.map(ids)).toEqual(scores.map(() => [1]));
    expect(itemAt(itemAt(seen, 5), 0).score).toBe(0.25);
    expect(state.nextId).toBe(2);
  });

  it('marks a hidden person lost and gives the same id back when they reappear', () => {
    const visible = (f: number) => f < 5 || f > 7;
    const frames = Array.from({ length: 11 }, (_, f) => (visible(f) ? [walker(f, 0.1)] : []));
    const { seen, state } = run(frames);
    expect(seen.map(ids)).toEqual(frames.map((_, f) => (visible(f) ? [1] : [])));
    expect(state.tracks.map((t) => t.status)).toEqual(['confirmed']);
    expect(state.nextId).toBe(2);
  });

  it('removes a lost track after bufferFrames and gives a returning person a new id', () => {
    const cfg = trackerConfigForFps(5, 0.6); // 3 frames
    const frames: Detection[][] = [[walker(0, 0.3, 0)], [walker(0, 0.3, 0)], [], [], []];
    const mid = run(frames, cfg);
    expect(mid.state.tracks.map((t) => t.status)).toEqual(['lost']);
    const { state, seen } = run([[], [walker(0, 0.3, 0)], [walker(0, 0.3, 0)]], cfg, mid.state);
    expect(seen.map(ids)).toEqual([[], [], [2]]);
    expect(state.tracks.map((t) => t.id)).toEqual([2]);
  });

  it('ignores detections with no area or a NaN score', () => {
    const flat = det({ x1: 0.3, y1: 0.5, x2: 0.3, y2: 0.8 });
    const nan = det(personBox(0.6, 0.8), Number.NaN);
    const { seen, state } = run([[flat, nan, walker(0, 0.1)]]);
    expect(ids(itemAt(seen, 0))).toEqual([1]);
    expect(state.tracks).toHaveLength(1);
  });

  it('is pure: the input state is not changed', () => {
    const first = stepTracker(createTrackerState(), [walker(0, 0.1)], config).state;
    const snapshot = JSON.stringify(first);
    stepTracker(first, [walker(1, 0.1)], config);
    expect(JSON.stringify(first)).toBe(snapshot);
  });

  describe('duplicate live and lost tracks', () => {
    /** A hand-built track sitting on `box` — the state is plain data, so a scene can be set up exactly. */
    const record = (id: number, status: TrackRecord['status'], box: Box, startFrame: number, lastFrame: number): TrackRecord => {
      const w = box.x2 - box.x1;
      const h = box.y2 - box.y1;
      const kf = kalmanInitiate([box.x1 + w / 2, box.y1 + h / 2, w / h, h]);
      return { id, status, mean: kf.mean, covariance: kf.covariance, score: 0.9, hits: lastFrame - startFrame + 1, startFrame, lastFrame };
    };
    const here = personBox(0.5, 0.8);
    const nearlyHere = personBox(0.505, 0.8);

    it('drops the lost one when the live track has been followed for longer', () => {
      const state: TrackerState = { frame: 10, nextId: 3, tracks: [record(1, 'confirmed', here, 1, 10), record(2, 'lost', nearlyHere, 5, 8)] };
      const step = stepTracker(state, [det(here)], config);
      expect(ids(step.tracks)).toEqual([1]);
      expect(step.state.tracks.map((t) => t.id)).toEqual([1]);
    });

    it('drops the live one when the lost track has been followed for longer', () => {
      const state: TrackerState = { frame: 10, nextId: 3, tracks: [record(1, 'confirmed', here, 9, 10), record(2, 'lost', nearlyHere, 1, 8)] };
      const step = stepTracker(state, [det(here)], config);
      expect(step.tracks).toEqual([]);
      expect(step.state.tracks.map((t) => [t.id, t.status])).toEqual([[2, 'lost']]);
    });

    it('keeps both when they are two different people', () => {
      const state: TrackerState = { frame: 10, nextId: 3, tracks: [record(1, 'confirmed', here, 1, 10), record(2, 'lost', personBox(0.8, 0.8), 5, 8)] };
      expect(stepTracker(state, [det(here)], config).state.tracks.map((t) => t.id)).toEqual([1, 2]);
    });
  });
});

describe('resetTracker', () => {
  it('forgets every track but keeps counting ids up', () => {
    const { state } = run([[walker(0, 0.1), walker(0, 0.5)]]);
    const reset = resetTracker(state);
    expect(reset).toEqual({ frame: 0, nextId: 3, tracks: [] });
    expect(ids(stepTracker(reset, [walker(0, 0.1)], config).tracks)).toEqual([3]);
  });
});

describe('trackBox', () => {
  it('turns the Kalman centre, aspect and height back into a box', () => {
    const { state } = run([[det(personBox(0.5, 0.8))]]);
    const box = trackBox(itemAt(state.tracks, 0));
    expect(box.x1).toBeCloseTo(0.44, 10);
    expect(box.y1).toBeCloseTo(0.5, 10);
    expect(box.x2).toBeCloseTo(0.56, 10);
    expect(box.y2).toBeCloseTo(0.8, 10);
  });
});
