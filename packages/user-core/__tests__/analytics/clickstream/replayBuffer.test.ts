import { describe, expect, it, vi } from 'vitest';
import { createReplayBuffer, type ReplayChunk } from '../../../src/analytics/clickstream/replayBuffer';

function setup(answers: { stored: boolean; reason: string | null }[] = [], overrides = {}) {
  let clock = Date.parse('2026-10-31T10:00:00.000Z');
  let session = 's1';
  const uploads: ReplayChunk[] = [];
  const timers: (() => void)[] = [];
  const onStop = vi.fn();
  const upload = vi.fn(async (chunk: ReplayChunk) => {
    uploads.push(chunk);
    return answers.shift() ?? { stored: true, reason: null };
  });
  const buffer = createReplayBuffer({
    kind: 'DOM',
    sessionId: () => session,
    screen: () => '/pods/:id',
    upload,
    onStop,
    maxEvents: 3,
    now: () => clock,
    setTimer: (run) => {
      timers.push(run);
      return timers.length;
    },
    clearTimer: () => undefined,
    ...overrides,
  });
  return { buffer, uploads, upload, onStop, timers, tick: (ms: number) => { clock += ms; }, setSession: (id: string) => { session = id; } };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createReplayBuffer', () => {
  it('cuts a chunk every maxEvents, numbered within the session', async () => {
    const { buffer, uploads, tick, setSession } = setup();
    buffer.push({ e: 1 });
    tick(500);
    buffer.push({ e: 2 });
    buffer.push({ e: 3 });
    await settle();
    expect(uploads[0]).toMatchObject({ session_id: 's1', seq: 0, kind: 'DOM', screen: '/pods/:id', event_count: 3 });
    expect(Date.parse(uploads[0].ended_at) - Date.parse(uploads[0].started_at)).toBe(500);
    buffer.push({ e: 4 });
    buffer.flush();
    await settle();
    expect(uploads[1].seq).toBe(1);
    setSession('s2');
    buffer.push({ e: 5 });
    buffer.flush();
    await settle();
    expect(uploads[2]).toMatchObject({ session_id: 's2', seq: 0 });
  });

  it('cuts after maxMs by its timer, and flush with nothing buffered sends nothing', async () => {
    const { buffer, uploads, timers } = setup();
    buffer.flush();
    buffer.push({ e: 1 });
    timers[0]();
    await settle();
    expect(uploads).toHaveLength(1);
  });

  it('stops for good on a refusal that means stop, and tells the surface', async () => {
    const { buffer, uploads, onStop } = setup([{ stored: false, reason: 'SWITCHED_OFF' }]);
    buffer.push(1);
    buffer.flush();
    await settle();
    expect(onStop).toHaveBeenCalledWith('SWITCHED_OFF');
    expect(buffer.isStopped()).toBe(true);
    buffer.push(2);
    buffer.flush();
    await settle();
    expect(uploads).toHaveLength(1);
  });

  it('retries a passing failure, gives a chunk up after three tries, and keeps at most maxPending chunks', async () => {
    const { buffer, uploads } = setup([
      { stored: false, reason: 'INVALID' },
      { stored: false, reason: null },
      { stored: false, reason: 'TOO_LARGE' },
    ]);
    buffer.push('a');
    buffer.flush();
    await settle();
    buffer.push('b');
    buffer.flush();
    await settle();
    buffer.push('c');
    buffer.flush();
    await settle();
    expect(uploads.map((chunk) => chunk.events[0])).toEqual(['a', 'a', 'a']);
    buffer.push('d');
    buffer.flush();
    await settle();
    expect(uploads.map((chunk) => chunk.events[0]).slice(3)).toEqual(['b', 'c', 'd']);
  });

  it('queues a chunk cut while another is uploading, and sends it right after', async () => {
    const { buffer, uploads } = setup();
    buffer.push('first');
    buffer.flush();
    buffer.push('second');
    buffer.flush();
    await settle();
    expect(uploads.map((chunk) => chunk.events[0])).toEqual(['first', 'second']);
  });

  it('treats an upload that throws as a passing failure', async () => {
    const { buffer, upload, onStop } = setup();
    upload.mockRejectedValueOnce(new Error('offline'));
    buffer.push(1);
    buffer.flush();
    await settle();
    expect(onStop).not.toHaveBeenCalled();
  });

  it('can be stopped by the surface, once', () => {
    const { buffer, onStop } = setup();
    buffer.push(1);
    buffer.stop();
    buffer.stop();
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledWith('STOPPED');
  });

  it('uses real timers and clock by default', async () => {
    vi.useFakeTimers();
    const upload = vi.fn(async () => ({ stored: true, reason: null }));
    const buffer = createReplayBuffer({ kind: 'UI_STATE', sessionId: () => 's', screen: () => 'Home', upload });
    buffer.push(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(upload).toHaveBeenCalledTimes(1);
    buffer.push(2);
    buffer.stop();
    vi.useRealTimers();
  });
});
