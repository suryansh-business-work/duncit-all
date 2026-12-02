/**
 * Reading what FFmpeg reports about a run, shared by every job that spawns it.
 * Kept apart from `@utils/ffmpeg` (the binary path) so suites that fake the
 * binary still get the real parsers.
 */

const DURATION = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/;

/** The length FFmpeg prints for its input (`Duration: 00:00:30.04`), in seconds; null when it printed none. */
export function parseDuration(stderr: string): number | null {
  const match = DURATION.exec(stderr);
  if (!match) return null;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return seconds > 0 ? seconds : null;
}

const OUT_TIME = /^out_time_(?:us|ms)=(\d+)$/;

/**
 * Seconds of output written so far, from one `-progress` line
 * (`out_time_us=1500000`; FFmpeg's `out_time_ms` is microseconds too, despite
 * its name). Null for every other line.
 */
export function progressSeconds(line: string): number | null {
  const match = OUT_TIME.exec(line.trim());
  return match ? Number(match[1]) / 1_000_000 : null;
}
