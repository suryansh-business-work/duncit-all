import { createCountsState, DEFAULT_COUNTS_CONFIG, pauseCounting, recordEvents, recordFrame, resumeCounting } from './counts';
import type { CountsConfig, CountsState } from './counts';
import { decodeDetections, DEFAULT_DECODE_CONFIG } from './detections';
import type { DecodeConfig, RawDetectorOutputs } from './detections';
import { createTrackerState, DEFAULT_TRACKER_CONFIG, resetTracker, stepTracker } from './bytetrack';
import type { TrackerConfig, TrackerState } from './bytetrack';
import { createLineState, DEFAULT_LINE_CROSSING_CONFIG, stepLine } from './lineCrossing';
import type { CountingLine, LineCrossingConfig, LineState } from './lineCrossing';
import { createZonesState, DEFAULT_ZONE_CONFIG, stepZones } from './zones';
import type { TableZone, ZoneConfig, ZonesState } from './zones';
import type { CrossingEvent, Detection, StreamGap, Track, ZoneChange } from './types';

/** Everything the camera remembers between frames — plain data, safe to persist. */
export interface PipelineState {
  tracker: TrackerState;
  line: LineState;
  zones: ZonesState;
  counts: CountsState;
}

export interface PipelineConfig {
  detection: DecodeConfig;
  tracker: TrackerConfig;
  /** The door line, or null on a camera that only watches tables. */
  line: CountingLine | null;
  lineCrossing: LineCrossingConfig;
  /** Table zones; empty on a door-only camera. */
  zones: TableZone[];
  zone: ZoneConfig;
  counts: CountsConfig;
}

export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  detection: DEFAULT_DECODE_CONFIG,
  tracker: DEFAULT_TRACKER_CONFIG,
  line: null,
  lineCrossing: DEFAULT_LINE_CROSSING_CONFIG,
  zones: [],
  zone: DEFAULT_ZONE_CONFIG,
  counts: DEFAULT_COUNTS_CONFIG,
};

export function createPipelineState(streamId: string, startedAt: number): PipelineState {
  'worklet';
  return { tracker: createTrackerState(), line: createLineState(), zones: createZonesState(), counts: createCountsState(streamId, startedAt) };
}

/** Staff paused counting: frames are skipped until `resumePipeline`. */
export function pausePipeline(state: PipelineState, at: number): PipelineState {
  'worklet';
  return { ...state, counts: pauseCounting(state.counts, at) };
}

/**
 * Counting again. The tracker starts over (ids keep counting up) — whoever was
 * in view before the pause is not where the old tracks say.
 */
export function resumePipeline(state: PipelineState, at: number): PipelineState {
  'worklet';
  if (state.counts.pausedAt === null) return state;
  return { ...state, tracker: resetTracker(state.tracker), counts: resumeCounting(state.counts, at) };
}

export interface FrameMeta {
  /** Frame time in ms (the camera timestamp, or Date.now() for an RTSP frame). */
  at: number;
}

export interface FrameResult {
  state: PipelineState;
  detections: Detection[];
  tracks: Track[];
  crossings: CrossingEvent[];
  zoneChanges: ZoneChange[];
  /** Set when this frame ended a stream gap (the tracker was reset). */
  gap: StreamGap | null;
  totals: { in: number; out: number; insideNow: number };
}

function totalsOf(counts: CountsState): FrameResult['totals'] {
  'worklet';
  return { in: counts.totalIn, out: counts.totalOut, insideNow: counts.insideNow };
}

/**
 * One call per processed frame: decode → track → count at the line → table
 * occupancy → totals. While counting is paused the frame is skipped entirely.
 * After a stream gap the tracker starts over (ids keep counting up), since
 * where people were seconds ago says nothing about where they are now.
 */
export function processFrame(state: PipelineState, raw: RawDetectorOutputs, frame: FrameMeta, config: PipelineConfig): FrameResult {
  'worklet';
  const empty = { detections: [], tracks: [], crossings: [], zoneChanges: [], gap: null };
  if (state.counts.pausedAt !== null) return { ...empty, state, totals: totalsOf(state.counts) };

  const framed = recordFrame(state.counts, frame.at, config.counts);
  const tracker = framed.gap ? resetTracker(state.tracker) : state.tracker;
  const detections = decodeDetections(raw, config.detection);
  const tracked = stepTracker(tracker, detections, config.tracker);
  const line = config.line ? stepLine(state.line, config.line, tracked.tracks, frame.at, config.lineCrossing) : { state: state.line, events: [] };
  const zones = stepZones(state.zones, config.zones, tracked.tracks, frame.at, config.zone);
  const counts = recordEvents(framed.state, line.events);
  return {
    state: { tracker: tracked.state, line: line.state, zones: zones.state, counts },
    detections,
    tracks: tracked.tracks,
    crossings: line.events,
    zoneChanges: zones.changes,
    gap: framed.gap,
    totals: totalsOf(counts),
  };
}
