import { describe, expect, it } from 'vitest';
import { TIMING } from '../../src/sessions/timing.ts';

describe('TIMING', () => {
  it('looks at the call every 5 seconds and rejoins at most twice', () => {
    expect(TIMING.meetingPollMs).toBe(5_000);
    expect(TIMING.rejoinAttempts).toBe(2);
  });

  it('never presses "Ask to join" faster than it looks at the page', () => {
    expect(TIMING.askRetryMs).toBeGreaterThan(TIMING.joinPollMs);
    expect(TIMING.maxAsks).toBeGreaterThanOrEqual(1);
  });

  it('keeps every single page step shorter than a browser launch', () => {
    expect(TIMING.stepMs).toBeLessThan(TIMING.launchMs);
    expect(TIMING.lostGraceMs).toBeGreaterThan(TIMING.meetingPollMs);
    expect(TIMING.joinScreenMs).toBeGreaterThan(TIMING.joinPollMs);
  });
});
