import type { RuntimeNetworkCamerasQuery } from '@/generated/graphql/graphql';

import { TOO_MANY_STREAMS, type RtspStreamProblem } from '../../../../modules/venue-rtsp-frames';
import { rtspUrlOf } from '../lan/rtsp';

/** A network camera (IP, RTSP, recorder channel) as this processor counts it. */
export type NetworkCamera = RuntimeNetworkCamerasQuery['venueCameraSources']['sources'][number];

/** A network camera whose address on the venue's network is known. */
export type ReachableCamera = NetworkCamera & { network: NonNullable<NetworkCamera['network']> };

export const isReachable = (camera: NetworkCamera): camera is ReachableCamera =>
  camera.network !== null;

/** The stream's address, with no sign-in in it (the module adds that in memory). */
export const streamUrlOf = (camera: ReachableCamera): string => rtspUrlOf(camera.network);

/** Why a stream is not sending pictures: the module's reasons, or this phone's cap on streams. */
export type StreamProblem = RtspStreamProblem | 'tooMany';

/** The first wait before trying a dropped stream again; it doubles each time, up to the cap. */
export const RETRY_FIRST_MS = 2_000;
export const RETRY_MAX_MS = 30_000;

export const retryDelay = (attempt: number): number =>
  Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt);

/**
 * True for a problem that may mend by itself (the network, a camera that
 * rebooted), so the stream is tried again. A refused password, a video format
 * this phone cannot decode, or too many streams wait for the staff.
 */
export const retriesAlone = (problem: StreamProblem): boolean =>
  problem === 'unreachable' || problem === 'ended' || problem === 'failed';

/** Why `open` refused: the cap on streams, or anything else as a plain failure. */
export function problemOfOpenError(error: unknown): StreamProblem {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
  return code === TOO_MANY_STREAMS ? 'tooMany' : 'failed';
}
