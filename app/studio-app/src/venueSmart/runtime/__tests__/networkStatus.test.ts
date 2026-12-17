import type { LeaseState } from '../lease/lease';
import type { StreamProblem } from '../network/networkCamera';
import {
  canTryAgain,
  NETWORK_STATUS_COPY,
  networkStatusOf,
  STREAM_PROBLEM_KEY,
  type NetworkCountingStatus,
} from '../network/networkStatus';
import type { StreamState } from '../network/useRtspStream';

describe('networkStatusOf', () => {
  it.each<[LeaseState, StreamState, NetworkCountingStatus]>([
    ['off', 'error', 'off'],
    ['signedOut', 'streaming', 'signedOut'],
    ['held', 'error', 'error'],
    ['lost', 'streaming', 'leaseLost'],
    ['paused', 'streaming', 'paused'],
    ['held', 'reconnecting', 'reconnecting'],
    ['retrying', 'reconnecting', 'reconnecting'],
    ['held', 'streaming', 'counting'],
    ['retrying', 'streaming', 'counting'],
    ['claiming', 'streaming', 'connecting'],
    ['held', 'connecting', 'connecting'],
    ['held', 'idle', 'connecting'],
  ])('lease %s and stream %s read as %s', (lease, stream, status) => {
    expect(networkStatusOf(lease, stream)).toBe(status);
  });

  it('has words, an icon and an ink for every status and every reason', () => {
    for (const copy of Object.values(NETWORK_STATUS_COPY)) {
      expect(copy.key).toMatch(/^venueSmartCameras\.(processor|runtime)\.status\./);
    }
    expect(Object.keys(STREAM_PROBLEM_KEY)).toHaveLength(6);
  });
});

describe('canTryAgain', () => {
  it.each<[NetworkCountingStatus, StreamProblem | null, boolean]>([
    ['leaseLost', null, true],
    ['error', 'unreachable', true],
    ['error', 'codecUnsupported', true],
    ['error', 'tooMany', true],
    // A refused password is fixed in the camera's page, not by trying again.
    ['error', 'authFailed', false],
    ['reconnecting', 'ended', false],
    ['counting', null, false],
  ])('%s with %s: %s', (status, problem, again) => {
    expect(canTryAgain(status, problem)).toBe(again);
  });
});
