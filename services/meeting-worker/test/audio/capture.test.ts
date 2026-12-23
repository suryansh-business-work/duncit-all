import { describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import { captureArgs, captureWith } from '../../src/audio/capture.ts';
import { operations } from '../helpers/quiet.ts';
import { fakeSpawn } from '../helpers/process.ts';

describe('captureArgs', () => {
  it('records the sink monitor as 16 kHz mono WAV segments of the given length', () => {
    const args = captureArgs('notetaker_s1.monitor', '/work/sessions/s1', 300);
    expect(args.join(' ')).toContain('-f pulse -i notetaker_s1.monitor');
    expect(args.join(' ')).toContain('-ac 1 -ar 16000 -c:a pcm_s16le');
    expect(args.join(' ')).toContain('-f segment -segment_time 300 -reset_timestamps 1');
    expect(args.at(-1)).toBe(path.join('/work/sessions/s1', 'seg%04d.wav'));
    expect(args).toContain('-nostdin');
  });
});

describe('captureWith', () => {
  it('starts ffmpeg with the arguments and stops it with SIGINT so the last file is finished', async () => {
    const tools = fakeSpawn();
    const capture = captureWith('/usr/bin/ffmpeg', tools.spawn)('src.monitor', '/dir', 60);
    expect(tools.starts()[0]).toEqual(['/usr/bin/ffmpeg', captureArgs('src.monitor', '/dir', 60), { stdio: ['ignore', 'ignore', 'pipe'] }]);
    expect(capture.running).toBe(true);
    const child = tools.latest();
    child.kill.mockImplementation((signal?: string) => {
      if (signal === 'SIGINT') setImmediate(() => child.emit('close', 255));
      return true;
    });
    await capture.stop();
    expect(child.kill).toHaveBeenCalledWith('SIGINT');
    expect(child.kill).not.toHaveBeenCalledWith('SIGKILL');
    expect(capture.running).toBe(false);
    // An exit it asked for is not a failure.
    expect(operations()).not.toContain('capture.exit');
  });

  it('kills ffmpeg when it does not finish after SIGINT', async () => {
    vi.useFakeTimers();
    try {
      const tools = fakeSpawn();
      const capture = captureWith('ffmpeg', tools.spawn)('src.monitor', '/dir', 60);
      const child = tools.latest();
      const stopping = capture.stop();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(child.kill).toHaveBeenLastCalledWith('SIGKILL');
      child.emit('close', null);
      await stopping;
      expect(capture.running).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('notices ffmpeg exiting on its own, and stopping it then does nothing', async () => {
    const tools = fakeSpawn();
    const capture = captureWith('ffmpeg', tools.spawn)('src.monitor', '/dir', 60);
    const child = tools.latest();
    await child.end(1, '', 'Connection refused');
    expect(capture.running).toBe(false);
    expect(operations()).toContain('capture.exit');
    await capture.stop();
    expect(child.kill).not.toHaveBeenCalled();
  });

  it('is not running when ffmpeg cannot start (a real spawn)', async () => {
    const capture = captureWith('/nonexistent/ffmpeg')('src.monitor', '/dir', 60);
    await vi.waitFor(() => expect(capture.running).toBe(false));
    expect(operations()).toContain('capture.error');
  });
});
