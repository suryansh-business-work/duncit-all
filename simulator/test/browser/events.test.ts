import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventLog, type WorkerEvent } from '../../src/browser/events.ts';

afterEach(() => {
  vi.useRealTimers();
});

describe('EventLog', () => {
  it('numbers and times what happened, in order', () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z') });
    const log = new EventLog();
    expect(log.last).toBe(0);
    expect(log.add('SESSION', 'STARTED', 'SYSTEM')).toEqual({
      seq: 1,
      at: '2026-12-01T10:00:00.000Z',
      category: 'SESSION',
      type: 'STARTED',
      actor: 'SYSTEM',
      data: {},
    });
    expect(log.add('INTERACTION', 'CLICK', 'HUMAN', { role: 'button' })).toMatchObject({ seq: 2, data: { role: 'button' } });
    expect(log.last).toBe(2);
  });

  it('answers only what a reader has not seen, up to its limit', () => {
    const log = new EventLog();
    for (let index = 0; index < 5; index += 1) log.add('CONSOLE', `LOG_${index}`, 'HUMAN');
    expect(log.after(2, 100).map((event) => event.seq)).toEqual([3, 4, 5]);
    expect(log.after(0, 2).map((event) => event.seq)).toEqual([1, 2]);
    expect(log.after(5, 100)).toEqual([]);
  });

  it('keeps the newest 2000 and goes on counting', () => {
    const log = new EventLog();
    for (let index = 0; index < 2_001; index += 1) log.add('CONSOLE', 'LOG', 'HUMAN');
    const kept = log.after(0, 5_000);
    expect(kept).toHaveLength(2_000);
    expect(kept[0]?.seq).toBe(2);
    expect(log.last).toBe(2_001);
  });

  it('tells its listeners until they leave', () => {
    const log = new EventLog();
    const heard: WorkerEvent[] = [];
    const off = log.subscribe((event) => heard.push(event));
    log.add('SESSION', 'STARTED', 'SYSTEM');
    off();
    log.add('SESSION', 'CLOSED', 'SYSTEM');
    expect(heard.map((event) => event.type)).toEqual(['STARTED']);
  });
});
