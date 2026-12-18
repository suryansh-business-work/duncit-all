import {
  DEFAULT_PIPELINE_CONFIG,
  lineWithInsidePoint,
  MIN_ENTRY_FPS,
  trackerConfigForFps,
  trackerConfigForSensitivity,
  type CameraKind,
  type CountingLine,
  type PipelineConfig,
  type TableZone,
  type VisionFps,
} from '@duncit/venue-vision';
import { lineSideMarker } from '@duncit/utils';

import { VenueCameraPurpose, type RuntimeCameraQuery } from '@/generated/graphql/graphql';

export type RuntimeCamera = RuntimeCameraQuery['venueCameraSource'];
type ServerLine = NonNullable<RuntimeCamera['counting_line']>;

/** The camera's purpose as venue-vision's frame-rate rules name it. */
export const cameraKindOf = (camera: Pick<RuntimeCamera, 'purpose'>): CameraKind =>
  camera.purpose === VenueCameraPurpose.Entry ? 'entry' : 'tables';

/** The camera's saved rate as one of the three levels; an entry camera never below MIN_ENTRY_FPS. */
export function startFps(camera: Pick<RuntimeCamera, 'purpose' | 'settings'>): VisionFps {
  const saved = camera.settings.fps;
  let level: VisionFps = 5;
  if (saved >= 15) level = 15;
  else if (saved >= 10) level = 10;
  return cameraKindOf(camera) === 'entry' && level < MIN_ENTRY_FPS ? MIN_ENTRY_FPS : level;
}

/**
 * The stored door line as venue-vision counts it. The stored side is read the
 * way the line editor draws it (`lineSideMarker`): the inside is the side that
 * marker sits on, so the two can never disagree.
 */
export function countingLineOf(line: ServerLine): CountingLine {
  const a = { x: line.x1, y: line.y1 };
  const b = { x: line.x2, y: line.y2 };
  return lineWithInsidePoint(a, b, lineSideMarker(a, b, line.in_side));
}

const SECOND = 1000;

/**
 * The camera as one frame-by-frame config: the door line (entry cameras), the
 * table zones (table cameras), the tracker sized for the rate. venue-vision
 * keeps one stay rule for every zone, so the strictest saved stay is used
 * (no table turns occupied sooner than any of its settings ask) and the
 * longest vacancy (never vacant sooner) — at least as long as the stay, as
 * venue-vision requires.
 */
export function pipelineConfigOf(camera: RuntimeCamera, fps: VisionFps): PipelineConfig {
  const zones: TableZone[] = camera.table_zones.map((zone) => ({
    tableId: zone.table_id,
    polygon: zone.polygon.map((corner) => ({ x: corner.x, y: corner.y })),
  }));
  const occupied =
    Math.max(0, ...camera.table_zones.map((zone) => zone.occupied_after_sec)) * SECOND;
  const vacant = Math.max(0, ...camera.table_zones.map((zone) => zone.vacant_after_sec)) * SECOND;
  const zoneDefaults = DEFAULT_PIPELINE_CONFIG.zone;
  return {
    ...DEFAULT_PIPELINE_CONFIG,
    tracker: trackerConfigForFps(fps, 2, trackerConfigForSensitivity('normal')),
    line: camera.counting_line ? countingLineOf(camera.counting_line) : null,
    zones,
    zone: {
      ...zoneDefaults,
      occupiedAfterMs: occupied || zoneDefaults.occupiedAfterMs,
      vacantAfterMs: Math.max(vacant || zoneDefaults.vacantAfterMs, occupied),
    },
  };
}

/** True when the camera has what counting needs: a door line, or at least one table zone. */
export const isReadyToCount = (camera: RuntimeCamera): boolean =>
  cameraKindOf(camera) === 'entry' ? Boolean(camera.counting_line) : camera.table_zones.length > 0;
