import {
  createPipelineState,
  decodeDetections,
  DEFAULT_DECODE_CONFIG,
  DEFAULT_PIPELINE_CONFIG,
  lineWithInsidePoint,
  processFrame,
  suggestFps,
} from '@duncit/venue-vision';
import type { CameraKind, Point, RawDetectorOutputs, TableZone, ThermalLevel, VisionFps } from '@duncit/venue-vision';
import { defineDemo, defineDemos } from '../types';

interface DecodeMock {
  /** ymin, xmin, ymax, xmax per row, exactly as the model returns them. */
  boxes: number[];
  classes: number[];
  scores: number[];
  count: number;
  person_class_id: number;
}

interface WalkMock {
  door: { from: Point; to: Point; inside: Point };
  /** One entry per processed frame (100 ms apart): each guest's feet position. */
  frames: { x: number; feet_y: number }[][];
}

interface TablesMock {
  table: TableZone;
  occupied_after_ms: number;
  /** One entry per second: how many guests sit at the table. */
  guests_per_second: number[];
}

interface FpsMock {
  current: VisionFps;
  thermal: ThermalLevel;
  avg_inference_ms: number;
  /** 'entry' (door line) never goes under 10 fps; 'tables' may drop to 5. */
  camera: CameraKind;
}

/** The model's four tensors for people standing with their feet at these points. */
function tensorsFor(people: { x: number; feet_y: number }[]): RawDetectorOutputs {
  return {
    boxes: people.flatMap((p) => [p.feet_y - 0.3, p.x - 0.06, p.feet_y, p.x + 0.06]),
    classes: people.map(() => 0),
    scores: people.map(() => 0.9),
    count: people.length,
  };
}

const T0 = 1_765_000_000_000;
const walkIn = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8];

export default defineDemos('venue-vision', [
  defineDemo<DecodeMock>({
    id: 'decode',
    title: 'From EfficientDet-Lite0 tensors to people',
    note: 'Row 2 is a chair (class 56), row 3 a second, weaker box on the same guest — NMS keeps one. Set person_class_id to 1 for a label map with background at 0.',
    mock: {
      boxes: [0.42, 0.18, 0.95, 0.36, 0.6, 0.5, 0.9, 0.62, 0.43, 0.19, 0.95, 0.37],
      classes: [0, 56, 0],
      scores: [0.91, 0.88, 0.47],
      count: 3,
      person_class_id: 0,
    },
    compute: (mock) => ({
      People: decodeDetections(mock, { ...DEFAULT_DECODE_CONFIG, personClassId: mock.person_class_id }),
    }),
  }),

  defineDemo<WalkMock>({
    id: 'door',
    title: 'Counting guests at the door',
    note: 'Two guests walk in side by side at 10 fps: ByteTrack gives each an id and each counts once. Add a guest who stands on the line (feet_y 0.5) — they never count.',
    mock: {
      door: { from: { x: 0.1, y: 0.5 }, to: { x: 0.9, y: 0.5 }, inside: { x: 0.5, y: 0.9 } },
      frames: walkIn.map((y) => [
        { x: 0.35, feet_y: y },
        { x: 0.62, feet_y: y },
      ]),
    },
    compute: (mock) => {
      const config = { ...DEFAULT_PIPELINE_CONFIG, line: lineWithInsidePoint(mock.door.from, mock.door.to, mock.door.inside) };
      let state = createPipelineState('demo-venue:door', T0);
      const crossings: string[] = [];
      let totals = { in: 0, out: 0, insideNow: 0 };
      for (const [i, people] of mock.frames.entries()) {
        const result = processFrame(state, tensorsFor(people), { at: T0 + (i + 1) * 100 }, config);
        state = result.state;
        crossings.push(...result.crossings.map((c) => `#${c.trackId} ${c.direction.toUpperCase()} at +${c.at - T0} ms`));
        totals = result.totals;
      }
      return { Crossings: crossings, Totals: totals };
    },
  }),

  defineDemo<TablesMock>({
    id: 'tables',
    title: 'When a table counts as occupied',
    note: 'Occupied once one guest has stayed occupied_after_ms without a break (people walking through never count); vacant again the zone default (60 s) after that guest was last seen.',
    mock: {
      table: {
        tableId: 'T4',
        polygon: [
          { x: 0.1, y: 0.3 },
          { x: 0.5, y: 0.3 },
          { x: 0.5, y: 0.9 },
          { x: 0.1, y: 0.9 },
        ],
      },
      occupied_after_ms: 10_000,
      guests_per_second: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 0, 0],
    },
    compute: (mock) => {
      const config = {
        ...DEFAULT_PIPELINE_CONFIG,
        zones: [mock.table],
        zone: { ...DEFAULT_PIPELINE_CONFIG.zone, occupiedAfterMs: mock.occupied_after_ms },
      };
      let state = createPipelineState('demo-venue:tables', T0);
      const changes: string[] = [];
      for (const [second, guests] of mock.guests_per_second.entries()) {
        const seated = Array.from({ length: guests }, (_, g) => ({ x: 0.2 + g * 0.15, feet_y: 0.85 }));
        const result = processFrame(state, tensorsFor(seated), { at: T0 + second * 1000 }, config);
        state = result.state;
        changes.push(...result.zoneChanges.map((c) => `${c.tableId} ${c.occupied ? 'occupied' : 'vacant'} at ${second} s`));
      }
      return { Changes: changes };
    },
  }),

  defineDemo<FpsMock>({
    id: 'fps',
    title: 'A cooler processing rate for a hot phone',
    note: 'Try thermal "serious" or "critical", or an avg_inference_ms above 80% of the frame budget. A door (entry) camera never drops under 10 fps; set camera to "tables" to see 5.',
    mock: { current: 15, thermal: 'nominal', avg_inference_ms: 38, camera: 'entry' },
    compute: (mock) => ({ 'Suggested fps': suggestFps(mock.current, mock.thermal, mock.avg_inference_ms, mock.camera) }),
  }),
]);
