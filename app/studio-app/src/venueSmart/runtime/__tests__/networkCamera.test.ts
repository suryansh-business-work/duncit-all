import {
  isReachable,
  problemOfOpenError,
  retriesAlone,
  retryDelay,
  RETRY_FIRST_MS,
  RETRY_MAX_MS,
  streamUrlOf,
  type ReachableCamera,
  type StreamProblem,
} from '../network/networkCamera';
import { NETWORK_DOOR } from '../__fixtures__/networkCamera';

describe('network cameras', () => {
  it('counts only a camera whose place on the network is known', () => {
    expect(isReachable(NETWORK_DOOR)).toBe(true);
    expect(isReachable({ ...NETWORK_DOOR, network: null })).toBe(false);
  });

  it('opens the stream at its RTSP address, with no sign-in in it', () => {
    expect(streamUrlOf(NETWORK_DOOR as ReachableCamera)).toBe('rtsp://192.168.1.20:554/stream1');
    const bare = { ...NETWORK_DOOR, network: { host: 'cam.local', port: 8554, path: 'live' } };
    expect(streamUrlOf(bare)).toBe('rtsp://cam.local:8554/live');
  });

  it('waits longer after each drop, never more than 30 s', () => {
    expect(retryDelay(0)).toBe(RETRY_FIRST_MS);
    expect(retryDelay(1)).toBe(4_000);
    expect(retryDelay(3)).toBe(16_000);
    expect(retryDelay(4)).toBe(RETRY_MAX_MS);
    expect(retryDelay(20)).toBe(RETRY_MAX_MS);
  });

  it.each<[StreamProblem, boolean]>([
    ['unreachable', true],
    ['ended', true],
    ['failed', true],
    ['authFailed', false],
    ['codecUnsupported', false],
    ['tooMany', false],
  ])('tries a stream that stopped with %s again by itself: %s', (problem, again) => {
    expect(retriesAlone(problem)).toBe(again);
  });

  it('reads the cap on streams from the error code, anything else as a plain failure', () => {
    expect(
      problemOfOpenError(Object.assign(new Error('cap'), { code: 'ERR_TOO_MANY_STREAMS' })),
    ).toBe('tooMany');
    expect(problemOfOpenError(Object.assign(new Error('url'), { code: 'ERR_STREAM_URL' }))).toBe(
      'failed',
    );
    expect(problemOfOpenError(new Error('no code'))).toBe('failed');
    expect(problemOfOpenError('text')).toBe('failed');
    expect(problemOfOpenError(null)).toBe('failed');
  });
});
