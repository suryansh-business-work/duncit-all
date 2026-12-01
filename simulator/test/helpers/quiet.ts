import { afterEach, beforeEach, vi } from 'vitest';

/**
 * Keeps the worker's own log lines out of the test output, and readable by the
 * test. Registered before any other helper, so it is the last to be undone and
 * what happens while a test is being cleaned up stays quiet too.
 */
export const logged: string[] = [];

beforeEach(() => {
  logged.length = 0;
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, 'write').mockImplementation((chunk: string | Uint8Array) => {
      logged.push(String(chunk));
      return true;
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** The operations that were logged, in order. */
export const operations = (): string[] => logged.map((line) => String((JSON.parse(line) as { operation: string }).operation));
