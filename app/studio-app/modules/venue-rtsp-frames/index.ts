import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

/**
 * Pictures from the venue's own network cameras (RTSP), for the on-device
 * person detector and, while the venue watches one, for its live view (Kotlin, modules/venue-rtsp-frames/android, androidx.media3).
 * Android only: `null` on iOS, web and jest, and every caller treats that as
 * "CCTV counting needs an Android processor phone".
 */

/** Why a stream stopped. */
export type RtspStreamProblem =
  'authFailed' | 'unreachable' | 'codecUnsupported' | 'ended' | 'failed';

/** A stream's state: opening, sending pictures, or stopped (with why). */
export type RtspStreamState = 'connecting' | 'streaming' | 'error';

export interface RtspStreamStateEvent {
  id: string;
  state: RtspStreamState;
  problem?: RtspStreamProblem | null;
}

/** The error code `open` throws once the phone already decodes `maxStreams` streams. */
export const TOO_MANY_STREAMS = 'ERR_TOO_MANY_STREAMS';

/** The native module (an Expo module object, which also emits the stream events). */
export interface RtspFramesModule {
  addListener(
    eventName: 'onStreamState',
    listener: (event: RtspStreamStateEvent) => void,
  ): EventSubscription;
  /** The most streams one phone decodes at once. */
  readonly maxStreams: number;
  /** Frames are this many pixels square, RGB: `frameSize² × 3` bytes. */
  readonly frameSize: number;
  isSupported(): boolean;
  /**
   * Opens (or reopens) a stream. The username and password are used for this
   * stream only, in memory: never stored, never logged. Throws
   * TOO_MANY_STREAMS past the cap.
   */
  open(id: string, url: string, username: string, password: string, fps: number): void;
  /** How many pictures a second the stream scales for the model. */
  setFps(id: string, fps: number): void;
  /** Copies the newest frame into `target`: its time in ms, or 0 when none is new since the last read. */
  readFrame(id: string, target: Uint8Array): number;
  /**
   * The newest picture as a JPEG for the live view, or null when there is none
   * yet. Asking is what makes the module keep one: nobody asks, nothing is made.
   */
  readJpeg(id: string): Uint8Array | null;
  close(id: string): void;
}

export const RtspFrames = requireOptionalNativeModule<RtspFramesModule>('VenueRtspFrames');

/** The module when this phone can decode camera streams, else null. */
export const rtspFramesOnThisPhone = (): RtspFramesModule | null =>
  RtspFrames?.isSupported() ? RtspFrames : null;
