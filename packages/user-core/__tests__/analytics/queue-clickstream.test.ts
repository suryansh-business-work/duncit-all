import { describe, expect, it, vi } from 'vitest';
import { createEventQueue, type QueueStorage } from '../../src/analytics/queue';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createEventQueue — clickstream options', () => {
  it('drops the least important items first when full, oldest of those first', () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const queue = createEventQueue<{ id: string; p: number }>({ send, maxBatch: 100, maxQueued: 3, priorityOf: (item) => item.p });
    queue.push({ id: 'essential', p: 0 });
    queue.push({ id: 'verbose-old', p: 2 });
    queue.push({ id: 'normal', p: 1 });
    queue.push({ id: 'verbose-new', p: 2 });
    queue.push({ id: 'essential-2', p: 0 });
    void queue.flush();
    expect(send).toHaveBeenCalledWith([{ id: 'essential', p: 0 }, { id: 'normal', p: 1 }, { id: 'essential-2', p: 0 }]);
  });

  it('waits longer after each failed send when backoff is on, and sends again once the wait is over', async () => {
    let clock = 0;
    let fail = true;
    const send = vi.fn(async () => {
      if (fail) throw new Error('offline');
    });
    const queue = createEventQueue<number>({ send, maxBatch: 10, backoffMs: 1_000, now: () => clock });
    queue.push(1);
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(1);
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(1);
    clock = 1_000;
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(2);
    clock = 2_500;
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(2);
    clock = 3_000;
    fail = false;
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(3);
    expect(queue.size()).toBe(0);
  });

  it('caps the backoff at a minute', async () => {
    let clock = 0;
    const send = vi.fn(async () => {
      throw new Error('offline');
    });
    const queue = createEventQueue<number>({ send, backoffMs: 1_000, now: () => clock });
    queue.push(1);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await queue.flush();
      clock += 60_000;
    }
    expect(send).toHaveBeenCalledTimes(8);
  });

  it('keeps the queue across restarts through its storage, oldest first', async () => {
    const saved: number[][] = [];
    const storage: QueueStorage<number> = { load: async () => [1, 2], save: async (items) => { saved.push([...items]); } };
    const send = vi.fn().mockResolvedValue(undefined);
    const queue = createEventQueue<number>({ send, maxBatch: 10, storage });
    queue.push(3);
    queue.push(4);
    await settle();
    expect(saved).toEqual([[3, 4]]);
    await queue.restore();
    expect(queue.size()).toBe(4);
    await queue.flush();
    expect(send).toHaveBeenCalledWith([1, 2, 3, 4]);
    await settle();
    expect(saved.at(-1)).toEqual([]);
  });

  it('survives storage that cannot be read or written', async () => {
    const storage: QueueStorage<number> = { load: async () => Promise.reject(new Error('corrupt')), save: async () => Promise.reject(new Error('full')) };
    const queue = createEventQueue<number>({ send: vi.fn().mockRejectedValue(new Error('x')), storage });
    await queue.restore();
    queue.push(1);
    await queue.flush();
    await settle();
    expect(queue.size()).toBe(1);
  });

  it('restore without storage does nothing; new limits apply at once', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const queue = createEventQueue<number>({ send, maxBatch: 10, maxQueued: 10 });
    await queue.restore();
    for (let index = 0; index < 6; index += 1) queue.push(index);
    queue.setLimits({ maxQueued: 4, maxBatch: 2 });
    expect(queue.size()).toBe(4);
    queue.setLimits({ maxQueued: 0, maxBatch: 0 });
    await queue.flush();
    expect(send).toHaveBeenNthCalledWith(1, [2, 3]);
    expect(send).toHaveBeenNthCalledWith(2, [4, 5]);
  });
});
