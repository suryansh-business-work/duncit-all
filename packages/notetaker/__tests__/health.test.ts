import { describe, expect, it } from 'vitest';
import { healthTiles } from '../src/tech/health';
import { en } from './testkit';
import { health } from './fixtures';

const valueOf = (tiles: ReturnType<typeof healthTiles>, key: string) => tiles.find((tile) => tile.key === key);

describe('healthTiles', () => {
  it('reads a healthy engine as numbers with units, nothing flagged', () => {
    const tiles = healthTiles(health(), en);
    expect(tiles.map((tile) => [tile.key, tile.value])).toEqual([
      ['worker', 'Reachable'],
      ['login', 'Signed in'],
      ['active', '1 of 2'],
      ['state', 'Taking new meetings'],
      ['workerCpu', '41.3%'],
      ['workerMemory', '62%'],
      ['workerDisk', '120.5 GB'],
      ['hostCpu', '35%'],
      ['hostMemory', '70.2%'],
      ['hostDisk', '80 GB'],
      ['queue', 'Queued: 2'],
      ['meetingsToday', '7'],
      ['failedToday', '0'],
      ['aiCost', '0.4213 USD'],
    ]);
    expect(tiles.every((tile) => tile.tone === undefined)).toBe(true);
  });

  it('says what the worker did not report instead of showing 0', () => {
    const tiles = healthTiles(health({ worker_cpu_percent: null, worker_memory_percent: null, worker_disk_free_gb: null }), en);
    expect(valueOf(tiles, 'workerCpu')?.value).toBe('Not reported');
    expect(valueOf(tiles, 'workerDisk')?.value).toBe('Not reported');
  });

  it('flags a worker that is down or not set up, with its error', () => {
    expect(valueOf(healthTiles(health({ worker_reachable: false, worker_error: 'ECONNREFUSED' }), en), 'worker')).toMatchObject({ value: 'Not reachable: ECONNREFUSED', tone: 'error' });
    expect(valueOf(healthTiles(health({ worker_reachable: false }), en), 'worker')?.value).toBe('Not reachable');
    expect(valueOf(healthTiles(health({ worker_configured: false }), en), 'worker')).toMatchObject({ value: 'Not configured', tone: 'error' });
  });

  it.each([
    ['LOGIN_REQUIRED', 'Sign-in needed', 'error'],
    ['VERIFICATION_REQUIRED', 'Google wants a verification', 'error'],
    ['UNKNOWN', 'Not checked yet', undefined],
  ])('words the Google sign-in %s', (state, value, tone) => {
    expect(valueOf(healthTiles(health({ login_state: state }), en), 'login')).toMatchObject({ value, tone });
  });

  it('flags a paused engine with its reason, failures today and an empty queue', () => {
    const tiles = healthTiles(health({ paused: true, pause_reason: 'CPU 93%', failed_today: 2, queue: [] }), en);
    expect(valueOf(tiles, 'state')).toMatchObject({ value: 'Paused: CPU 93%', tone: 'warning' });
    expect(valueOf(tiles, 'failedToday')).toMatchObject({ value: '2', tone: 'warning' });
    expect(valueOf(tiles, 'queue')?.value).toBe('Nothing waiting');
    expect(valueOf(healthTiles(health({ paused: true }), en), 'state')?.value).toBe('Paused');
  });
});
