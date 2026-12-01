import { afterEach, describe, expect, it, vi } from 'vitest';
import { log } from '../src/log.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function written(stream: NodeJS.WriteStream): string[] {
  const lines: string[] = [];
  vi.spyOn(stream, 'write').mockImplementation((chunk: string | Uint8Array) => {
    lines.push(String(chunk));
    return true;
  });
  return lines;
}

const parsed = (lines: readonly string[]): unknown[] => lines.map((line) => JSON.parse(line) as unknown);

describe('log', () => {
  it('writes one JSON line to stdout for information', () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z') });
    const out = written(process.stdout);
    const err = written(process.stderr);
    log.info('session.open', { session: 'abc' });
    log.info('started');
    expect(parsed(out)).toEqual([
      { level: 'info', component: 'simulator', operation: 'session.open', at: '2026-12-01T10:00:00.000Z', session: 'abc' },
      { level: 'info', component: 'simulator', operation: 'started', at: '2026-12-01T10:00:00.000Z' },
    ]);
    expect(out.every((line) => line.indexOf('\n') === line.length - 1)).toBe(true);
    expect(err).toEqual([]);
  });

  it('writes warnings to stderr', () => {
    const out = written(process.stdout);
    const err = written(process.stderr);
    log.warn('sweep.failed', { name: 'Error' });
    log.warn('plain');
    expect(parsed(err)).toMatchObject([
      { level: 'warn', operation: 'sweep.failed', name: 'Error' },
      { level: 'warn', operation: 'plain' },
    ]);
    expect(out).toEqual([]);
  });
});
