import { describe, expect, it } from 'vitest';
import { errorName, log, safeUrl } from '../src/log.ts';
import { entries, logged } from './helpers/quiet.ts';

describe('log', () => {
  it('writes one JSON line per entry, info to stdout and warnings to stderr', () => {
    log.info('session.start', { session: 's1' });
    log.warn('capture.exit');
    expect(logged.every((line) => line.endsWith('\n'))).toBe(true);
    expect(entries()).toEqual([
      expect.objectContaining({ level: 'info', component: 'meeting-worker', operation: 'session.start', session: 's1', at: expect.any(String) }),
      expect.objectContaining({ level: 'warn', component: 'meeting-worker', operation: 'capture.exit' }),
    ]);
    expect(process.stdout.write).toHaveBeenCalledTimes(1);
    expect(process.stderr.write).toHaveBeenCalledTimes(1);
  });
});

describe('safeUrl', () => {
  it('drops the query string, which can carry an invite token', () => {
    expect(safeUrl('https://meet.google.com/abc-defg-hij?authuser=1&pli=1')).toBe('https://meet.google.com/abc-defg-hij');
  });

  it('never echoes something that is not a URL', () => {
    expect(safeUrl('not a url with secret')).toBe('invalid-url');
  });
});

describe('errorName', () => {
  it('names the error, never its message', () => {
    expect(errorName(new TypeError('page said something private'))).toBe('TypeError');
    expect(errorName('a string')).toBe('string');
  });
});
