import { linearAssignment } from './assignment';
import { iou } from './geometry';
import { itemAt } from './indexed';
import { kalmanInitiate, kalmanPredict, kalmanUpdate } from './kalman';
import type { Box, Detection, Track } from './types';

/**
 * ByteTrack (Zhang et al., 2022) as a pure state-in/state-out step, ported
 * from the reference `byte_tracker.py`:
 *
 * 1. Every known track is moved one frame forward by its Kalman filter.
 * 2. Confident detections (score ≥ trackThresh) are matched to the confirmed
 *    and lost tracks by IoU — a lost track that matches comes back with its id.
 * 3. LOW-score detections (lowThresh < score < trackThresh) get a second
 *    chance against the confirmed tracks still unmatched. This is ByteTrack's
 *    point: a person half hidden behind a pillar scores low, and matching that
 *    weak box keeps their id instead of starting a new person.
 * 4. Tentative tracks are matched to the confident detections left over;
 *    a tentative track that misses a frame is dropped.
 * 5. Confident detections still unmatched (score ≥ newTrackThresh) start
 *    tentative tracks. One that is matched until it has `minHits` hits is
 *    confirmed and only then given its id — so ids count people, not noise.
 * 6. A lost track older than `bufferFrames` is removed for good.
 *
 * Differences from the reference, both deliberate: tentative tracks are also
 * predicted (the reference skips them, which only makes their match worse),
 * and ids are issued on confirmation rather than at birth.
 */

export type TrackStatus = 'tentative' | 'confirmed' | 'lost';

export interface TrackRecord {
  /** 0 while tentative; the stable id from confirmation on. */
  id: number;
  status: TrackStatus;
  mean: number[];
  covariance: number[];
  score: number;
  hits: number;
  startFrame: number;
  lastFrame: number;
}

export interface TrackerState {
  frame: number;
  nextId: number;
  tracks: TrackRecord[];
}

export interface TrackerConfig {
  /** A detection at or above this is "high" (first association, may start a track). */
  trackThresh: number;
  /** A detection above this but below trackThresh is "low" (second association only). */
  lowThresh: number;
  /** A leftover high detection needs at least this to start a new track. */
  newTrackThresh: number;
  /** Max cost (1 − IoU) for the first association. */
  matchThresh: number;
  /** Max cost (1 − IoU) for the low-score association. */
  lowMatchThresh: number;
  /** Max cost (1 − IoU) for matching tentative tracks. */
  tentativeMatchThresh: number;
  /** Hits a tentative track needs to be confirmed. */
  minHits: number;
  /** Frames a lost track is kept for re-identification before it is removed. */
  bufferFrames: number;
  /** A live and a lost track overlapping more than this (IoU) are one person. */
  duplicateIoU: number;
}

/** The reference defaults (MOT17), with a 2-second lost buffer at 10 fps. */
export const DEFAULT_TRACKER_CONFIG: TrackerConfig = {
  trackThresh: 0.5,
  lowThresh: 0.1,
  newTrackThresh: 0.6,
  matchThresh: 0.8,
  lowMatchThresh: 0.5,
  tentativeMatchThresh: 0.7,
  minHits: 2,
  bufferFrames: 20,
  duplicateIoU: 0.85,
};

/**
 * The same tracker tuned for a processing rate: the lost buffer is a TIME
 * (default 2 s — long enough for someone to pass behind a pillar or another
 * guest), so it is 10 frames at 5 fps, 20 at 10 fps and 30 at 15 fps.
 */
export function trackerConfigForFps(fps: number, lostSeconds = 2, base: TrackerConfig = DEFAULT_TRACKER_CONFIG): TrackerConfig {
  'worklet';
  return { ...base, bufferFrames: Math.max(1, Math.round(fps * lostSeconds)) };
}

/**
 * How readily a camera turns weak person boxes into people.
 *
 * `normal` keeps the ByteTrack reference thresholds (0.5 / 0.6): the safe
 * choice, fewest id splits. `high` lowers them to 0.3 / 0.4 for a camera
 * where people look small or half hidden (a far door, guests seated behind a
 * table): EfficientDet-Lite0 int8 often scores them 0.4–0.6, under the
 * reference bar. On OpenCV's vtest.avi, `high` found 12 of 13 eye-counted door
 * crossings against 11 for `normal`, with no false count, but split people
 * into 40% more ids — so it is a per-camera choice, not the default.
 * A one-frame blip still never gets an id (`minHits`), and static clutter
 * scoring under 0.3 never starts a track.
 */
export type CameraSensitivity = 'normal' | 'high';

/** `base` with the detection thresholds for this sensitivity; `normal` returns `base` unchanged. */
export function trackerConfigForSensitivity(sensitivity: CameraSensitivity, base: TrackerConfig = DEFAULT_TRACKER_CONFIG): TrackerConfig {
  'worklet';
  return sensitivity === 'high' ? { ...base, trackThresh: 0.3, newTrackThresh: 0.4 } : base;
}

export function createTrackerState(nextId = 1): TrackerState {
  'worklet';
  return { frame: 0, nextId, tracks: [] };
}

/**
 * Forgets every track but keeps the id counter, so ids stay unique. For a
 * stream gap: after seconds without frames, a lost track's predicted box says
 * nothing about where anyone is now.
 */
export function resetTracker(state: TrackerState): TrackerState {
  'worklet';
  return createTrackerState(state.nextId);
}

function toXyah(box: Box): number[] {
  'worklet';
  const w = box.x2 - box.x1;
  const h = box.y2 - box.y1;
  return [box.x1 + w / 2, box.y1 + h / 2, w / h, h];
}

/** The box a track's Kalman state stands for. */
export function trackBox(track: TrackRecord): Box {
  'worklet';
  const { mean } = track;
  const x = itemAt(mean, 0);
  const y = itemAt(mean, 1);
  const a = itemAt(mean, 2);
  const h = itemAt(mean, 3);
  const w = a * h;
  return { x1: x - w / 2, y1: y - h / 2, x2: x + w / 2, y2: y + h / 2 };
}

function isValidDetection(d: Detection): boolean {
  'worklet';
  return Number.isFinite(d.score) && d.box.x2 > d.box.x1 && d.box.y2 > d.box.y1;
}

function predict(track: TrackRecord): TrackRecord {
  'worklet';
  const kf = kalmanPredict(track, track.status === 'lost');
  return { ...track, mean: kf.mean, covariance: kf.covariance };
}

/** Folds a matched detection into a track; a lost track comes back confirmed. */
function absorb(track: TrackRecord, det: Detection, frame: number, minHits: number): TrackRecord {
  'worklet';
  const kf = kalmanUpdate(track, toXyah(det.box));
  const hits = track.hits + 1;
  const status: TrackStatus = track.status === 'tentative' && hits < minHits ? 'tentative' : 'confirmed';
  return { ...track, mean: kf.mean, covariance: kf.covariance, score: det.score, hits, lastFrame: frame, status };
}

function spawn(det: Detection, frame: number, confirmed: boolean): TrackRecord {
  'worklet';
  const kf = kalmanInitiate(toXyah(det.box));
  const status: TrackStatus = confirmed ? 'confirmed' : 'tentative';
  return { id: 0, status, mean: kf.mean, covariance: kf.covariance, score: det.score, hits: 1, startFrame: frame, lastFrame: frame };
}

interface Association {
  /** Tracks after this step, matched ones already absorbed. */
  matched: TrackRecord[];
  unmatchedTracks: TrackRecord[];
  unmatchedDets: Detection[];
}

/** IoU-cost association of `tracks` to `dets`, absorbing every match. */
function associate(tracks: TrackRecord[], dets: Detection[], limit: number, frame: number, minHits: number): Association {
  'worklet';
  const boxes = tracks.map(trackBox);
  const cost = boxes.map((box) => dets.map((d) => 1 - iou(box, d.box)));
  const result = linearAssignment(cost, dets.length, limit);
  return {
    matched: result.matches.map(([t, d]) => absorb(itemAt(tracks, t), itemAt(dets, d), frame, minHits)),
    unmatchedTracks: result.unmatchedRows.map((t) => itemAt(tracks, t)),
    unmatchedDets: result.unmatchedCols.map((d) => itemAt(dets, d)),
  };
}

/**
 * Reference `remove_duplicate_stracks`: a live track and a lost track on the
 * same box are one person; the one followed for longer keeps it.
 */
function dropDuplicates(live: TrackRecord[], lost: TrackRecord[], minIoU: number): TrackRecord[] {
  'worklet';
  const all = [...live, ...lost];
  const dropped = new Array<boolean>(all.length).fill(false);
  for (let i = 0; i < live.length; i++) {
    for (let j = live.length; j < all.length; j++) {
      const live = itemAt(all, i);
      const other = itemAt(all, j);
      if (iou(trackBox(live), trackBox(other)) <= minIoU) continue;
      const liveIsOlder = live.lastFrame - live.startFrame > other.lastFrame - other.startFrame;
      dropped[liveIsOlder ? j : i] = true;
    }
  }
  return all.filter((_, i) => !dropped[i]);
}

/** Issues ids to newly confirmed tracks, oldest first so the order is stable. */
function issueIds(tracks: TrackRecord[], nextId: number): { tracks: TrackRecord[]; nextId: number } {
  'worklet';
  let id = nextId;
  const out = tracks.map((t) => (t.id === 0 && t.status === 'confirmed' ? { ...t, id: id++ } : t));
  return { tracks: out, nextId: id };
}

function toOutput(t: TrackRecord, frame: number): Track {
  'worklet';
  return { id: t.id, box: trackBox(t), score: t.score, hits: t.hits, age: frame - t.startFrame + 1 };
}

export interface TrackerStep {
  state: TrackerState;
  /** Confirmed tracks matched in THIS frame, by id. */
  tracks: Track[];
}

/** One frame of ByteTrack. Pure: `state` is never changed. */
export function stepTracker(state: TrackerState, detections: readonly Detection[], config: TrackerConfig): TrackerStep {
  'worklet';
  const frame = state.frame + 1;
  const valid = detections.filter(isValidDetection);
  const high = valid.filter((d) => d.score >= config.trackThresh);
  const low = valid.filter((d) => d.score > config.lowThresh && d.score < config.trackThresh);
  const predicted = state.tracks.map(predict);
  const pool = predicted.filter((t) => t.status !== 'tentative');
  const tentative = predicted.filter((t) => t.status === 'tentative');

  const first = associate(pool, high, config.matchThresh, frame, config.minHits);
  const stillTracked = first.unmatchedTracks.filter((t) => t.status === 'confirmed');
  const stillLost = first.unmatchedTracks.filter((t) => t.status === 'lost');
  const second = associate(stillTracked, low, config.lowMatchThresh, frame, config.minHits);
  const newlyLost = second.unmatchedTracks.map((t): TrackRecord => ({ ...t, status: 'lost' }));
  const third = associate(tentative, first.unmatchedDets, config.tentativeMatchThresh, frame, config.minHits);
  const born = third.unmatchedDets
    .filter((d) => d.score >= config.newTrackThresh)
    .map((d) => spawn(d, frame, frame === 1 || config.minHits <= 1));

  const live = [...first.matched, ...second.matched, ...third.matched, ...born];
  const lost = [...stillLost, ...newlyLost].filter((t) => frame - t.lastFrame <= config.bufferFrames);
  const kept = dropDuplicates(live, lost, config.duplicateIoU);
  const issued = issueIds(kept, state.nextId);
  const visible = issued.tracks
    .filter((t) => t.status === 'confirmed' && t.lastFrame === frame)
    .map((t) => toOutput(t, frame))
    .sort((a, b) => a.id - b.id);
  return { state: { frame, nextId: issued.nextId, tracks: issued.tracks }, tracks: visible };
}
