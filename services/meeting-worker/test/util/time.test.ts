import { describe, expect, it } from 'vitest';
import { pause, withTimeout } from '../../src/util/time.ts';

describe('pause', () => {
  it('waits the time it is given', async () => {
    const started = Date.now();
    await pause(30, new AbortController().signal);
    expect(Date.now() - started).toBeGreaterThanOrEqual(25);
  });

  it('stops waiting as soon as the signal fires, without throwing', async () => {
    const stopper = new AbortController();
    const started = Date.now();
    const waiting = pause(60_000, stopper.signal);
    stopper.abort();
    await expect(waiting).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe('withTimeout', () => {
  it('answers with the value when it comes in time', async () => {
    await expect(withTimeout(Promise.resolve(7), 1_000, () => new Error('late'))).resolves.toBe(7);
  });

  it('passes the promise’s own failure through', async () => {
    await expect(withTimeout(Promise.reject(new Error('broken')), 1_000, () => new Error('late'))).rejects.toThrow('broken');
  });

  it('fails with the given error once the time is up', async () => {
    const never = new Promise<number>(() => undefined);
    await expect(withTimeout(never, 10, () => new RangeError('late'))).rejects.toThrow(RangeError);
  });
});
