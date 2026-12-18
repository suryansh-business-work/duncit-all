/**
 * The processing rate. The camera keeps delivering 30 fps; the app runs the
 * model on one frame in every few. 10 fps is plenty for a walking person;
 * 5 fps keeps an old phone cool (table cameras only); 15 fps helps a busy, fast door.
 */
export type VisionFps = 5 | 10 | 15;

export const VISION_FPS_LEVELS: readonly VisionFps[] = [5, 10, 15];

/**
 * What a camera watches. An `entry` camera counts IN/OUT at a door line; a
 * `tables` camera only watches table zones.
 */
export type CameraKind = 'entry' | 'tables';

/**
 * The slowest rate an entry camera may run at. A door needs at least 8 fps:
 * below that a walking person moves so far between frames that the tracker's
 * box-overlap match fails, ids split and crossings are lost (on OpenCV's
 * vtest.avi, 5 fps found 9 of 13 eye-counted crossings and issued 51 ids;
 * 10 fps found 11 of 13 with 33 ids). 10 is the lowest level at or above 8.
 */
export const MIN_ENTRY_FPS: VisionFps = 10;

/**
 * Whether to run the model on the frame arriving at `now` (ms). The 10%
 * tolerance lets a 30 fps camera hit 10 fps exactly (every 3rd frame lands at
 * 99.9 ms, not a hair over 100).
 */
export function shouldProcessFrame(lastProcessedAt: number | null, now: number, fps: number): boolean {
  'worklet';
  return lastProcessedAt === null || now - lastProcessedAt >= (1000 / fps) * 0.9;
}

/**
 * The phone's thermal state. iOS reports these four names
 * (`ProcessInfo.thermalState`); on Android map PowerManager's status:
 * NONE/LIGHT → nominal, MODERATE → fair, SEVERE → serious,
 * CRITICAL/EMERGENCY/SHUTDOWN → critical.
 */
export type ThermalLevel = 'nominal' | 'fair' | 'serious' | 'critical';

function stepDown(fps: VisionFps): VisionFps {
  'worklet';
  return fps === 15 ? 10 : 5;
}

function floorFor(kind: CameraKind): VisionFps {
  'worklet';
  return kind === 'entry' ? MIN_ENTRY_FPS : 5;
}

/**
 * A gentler rate when the phone is hot or the model cannot keep up — going
 * back up is the user's call. `avgInferenceMs` over 80% of the frame budget
 * means frames are queueing.
 *
 * An `entry` camera (the default) never goes below `MIN_ENTRY_FPS`, even at
 * `critical`, and a door camera found below it is brought back up to it: a
 * hot phone at the door should be cooled or moved, not left miscounting.
 * A `tables` camera may drop to 5 fps.
 */
export function suggestFps(current: VisionFps, thermal: ThermalLevel, avgInferenceMs?: number, kind: CameraKind = 'entry'): VisionFps {
  'worklet';
  const floor = floorFor(kind);
  const tooSlow = avgInferenceMs !== undefined && avgInferenceMs > (1000 / current) * 0.8;
  let suggested = current;
  if (thermal === 'critical') suggested = 5;
  else if (thermal === 'serious' || tooSlow) suggested = stepDown(current);
  return suggested < floor ? floor : suggested;
}
