import { countsFrames, type LeaseState } from '../lease/lease';
import type { StatusCopy } from '../screens/statusCopy';
import type { StreamProblem } from './networkCamera';
import type { StreamState } from './useRtspStream';

/**
 * One network camera's state in one word, the most pressing first: the
 * feature or the pairing gone, a stream that waits for the staff, the lease
 * or a pause, then the stream finding its feet.
 */
export type NetworkCountingStatus =
  | 'off'
  | 'signedOut'
  | 'error'
  | 'leaseLost'
  | 'paused'
  | 'reconnecting'
  | 'connecting'
  | 'counting';

export function networkStatusOf(lease: LeaseState, stream: StreamState): NetworkCountingStatus {
  if (lease === 'off' || lease === 'signedOut') return lease;
  if (stream === 'error') return 'error';
  if (lease === 'lost') return 'leaseLost';
  if (lease === 'paused') return 'paused';
  if (stream === 'reconnecting') return 'reconnecting';
  return stream === 'streaming' && countsFrames(lease) ? 'counting' : 'connecting';
}

const KEY = 'venueSmartCameras.processor.status';
const SHARED = 'venueSmartCameras.runtime.status';

export const NETWORK_STATUS_COPY: Readonly<Record<NetworkCountingStatus, StatusCopy>> = {
  counting: { key: `${SHARED}.counting`, icon: 'fiber-manual-record', tone: 'success' },
  connecting: { key: `${KEY}.connecting`, icon: 'hourglass-empty', tone: 'muted' },
  reconnecting: { key: `${KEY}.reconnecting`, icon: 'sync', tone: 'warning' },
  error: { key: `${KEY}.error`, icon: 'error-outline', tone: 'danger' },
  paused: { key: `${SHARED}.paused`, icon: 'pause-circle-outline', tone: 'warning' },
  leaseLost: { key: `${KEY}.leaseLost`, icon: 'phonelink-erase', tone: 'warning' },
  off: { key: `${SHARED}.off`, icon: 'toggle-off', tone: 'muted' },
  signedOut: { key: `${SHARED}.signedOut`, icon: 'logout', tone: 'danger' },
};

/** Why the stream is not sending pictures, in plain words with what to do. */
export const STREAM_PROBLEM_KEY: Readonly<Record<StreamProblem, string>> = {
  authFailed: 'venueSmartCameras.processor.problem.authFailed',
  unreachable: 'venueSmartCameras.processor.problem.unreachable',
  codecUnsupported: 'venueSmartCameras.processor.problem.codecUnsupported',
  ended: 'venueSmartCameras.processor.problem.ended',
  failed: 'venueSmartCameras.processor.problem.failed',
  tooMany: 'venueSmartCameras.processor.problem.tooMany',
};

/** True when "Try again" is the fix: the stream or the lease, not a password. */
export const canTryAgain = (
  status: NetworkCountingStatus,
  problem: StreamProblem | null,
): boolean => status === 'leaseLost' || (status === 'error' && problem !== 'authFailed');
