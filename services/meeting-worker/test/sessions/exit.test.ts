import { describe, expect, it } from 'vitest';
import { MeetingSession } from '../../src/sessions/session.ts';
import type { SessionSpec } from '../../src/sessions/spec.ts';
import { FakeMeetPage, PRE_JOIN, QUIET, SPEC, WAITING, harness, inCall, screen, sequence, tempDir, type Harness, type Screens } from '../helpers/meet.ts';

const MINUTE = 60_000;
/** How often the worker looks at the call (TEST_TIMING.meetingPollMs). */
const LOOK = 5_000;

/** The meeting is a minute after the worker was told to join, as the server sends it. */
function meeting(world: Harness, over: Partial<SessionSpec> = {}): SessionSpec {
  return {
    ...SPEC,
    max_minutes: 120,
    alone_minutes: 3,
    wait_minutes: 15,
    admission_timeout_seconds: 900,
    silence_minutes: 0,
    starts_at: new Date(world.clock.now + MINUTE).toISOString(),
    ...over,
  };
}

async function run(world: Harness, spec: SessionSpec) {
  const startsAt = Date.parse(String(spec.starts_at));
  const session = new MeetingSession(spec, await tempDir(), world.deps);
  session.start();
  await session.done;
  const view = await session.view();
  return { view, sinceStart: Date.parse(String(view.ended_at)) - startsAt };
}

/** `screens` while the call is younger than `ms` after the meeting time, then `later`. */
function until(world: Harness, ms: number, screens: Screens, later: Screens): FakeMeetPage {
  const from = world.clock.now + MINUTE;
  let turns = 0;
  return new FakeMeetPage((turn) => (world.clock.now - from < ms ? screens(turn) : later(turns++)));
}

const alone = sequence(PRE_JOIN, inCall(1));

describe('nobody is there yet', () => {
  it('waits for a host who is five minutes late', async () => {
    const world = harness([]);
    const page = until(world, 5 * MINUTE, alone, sequence(inCall(2), inCall(2), screen('The call ended')));
    world.launch.mockImplementation(async () => ({ open: async () => page, close: async () => undefined }));
    const { view } = await run(world, meeting(world));
    expect(view).toMatchObject({ state: 'LEFT', reason_code: 'MEETING_ENDED' });
  });

  it('leaves 15 minutes after the meeting time when nobody came at all', async () => {
    const world = harness([new FakeMeetPage(alone)]);
    const { view, sinceStart } = await run(world, meeting(world));
    expect(view).toMatchObject({ state: 'LEFT', reason_code: 'NOBODY_CAME', reason: 'Nobody else joined the call' });
    expect(sinceStart).toBeGreaterThanOrEqual(15 * MINUTE);
    expect(sinceStart).toBeLessThan(15 * MINUTE + 2 * LOOK);
  });

  it('still stays a little when it was let in after that time', async () => {
    const world = harness([new FakeMeetPage(alone)]);
    const { view, sinceStart } = await run(world, meeting(world, { starts_at: new Date(world.clock.now - 30 * MINUTE).toISOString() }));
    expect(view.reason_code).toBe('NOBODY_CAME');
    expect(sinceStart).toBeGreaterThanOrEqual(33 * MINUTE);
  });

  it('waits like alone_minutes for an API server that sends no waiting time', async () => {
    const world = harness([new FakeMeetPage(alone)]);
    const { view, sinceStart } = await run(world, meeting(world, { wait_minutes: undefined, starts_at: new Date(world.clock.now).toISOString() }));
    expect(view.reason_code).toBe('NOBODY_CAME');
    expect(sinceStart).toBeLessThan(3 * MINUTE + 2 * LOOK);
  });
});

describe('everyone left', () => {
  it('leaves alone_minutes after the last person went', async () => {
    const world = harness([]);
    const page = until(world, 10 * MINUTE, sequence(PRE_JOIN, inCall(3)), sequence(inCall(1)));
    world.launch.mockImplementation(async () => ({ open: async () => page, close: async () => undefined }));
    const { view, sinceStart } = await run(world, meeting(world));
    expect(view).toMatchObject({ state: 'LEFT', reason_code: 'ALONE', reason: 'Everyone else left the call' });
    expect(sinceStart).toBeGreaterThanOrEqual(13 * MINUTE);
    expect(sinceStart).toBeLessThan(13 * MINUTE + 2 * LOOK);
  });

  it('keeps counting when the count stops being readable and nothing is heard', async () => {
    const world = harness([]);
    world.audio.heard = QUIET;
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), inCall(2), inCall(1), inCall(null)));
    world.launch.mockImplementation(async () => ({ open: async () => page, close: async () => undefined }));
    const { view, sinceStart } = await run(world, meeting(world));
    expect(view.reason_code).toBe('ALONE');
    expect(sinceStart).toBeLessThan(5 * MINUTE);
  });

  it('does not call itself alone while someone is heard and the count is unreadable', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN, inCall(2), inCall(1), inCall(null)))]);
    const { view } = await run(world, meeting(world, { max_minutes: 20 }));
    expect(view.reason_code).toBe('MAX_MINUTES');
  });

  it('does not sit in an empty call for the whole time limit when the count was never readable', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN, inCall(null)))]);
    world.audio.heard = QUIET;
    const { view, sinceStart } = await run(world, meeting(world));
    expect(view.reason_code).toBe('NOBODY_CAME');
    expect(sinceStart).toBeLessThan(15 * MINUTE + 2 * LOOK);
  });
});

describe('a silent call', () => {
  const talking = sequence(PRE_JOIN, inCall(3));

  it('says so a minute before, then leaves after 15 minutes without a sound', async () => {
    const world = harness([new FakeMeetPage(talking)]);
    world.audio.heard = QUIET;
    const page = world.launch;
    const spec = meeting(world, { silence_minutes: 15, silence_warning_minutes: 1, silence_message: 'Leaving in a minute', starts_at: new Date(world.clock.now).toISOString() });
    const fake = new FakeMeetPage(talking);
    const warnedAt: number[] = [];
    fake.sendChat.mockImplementation(async (message) => {
      if (message === 'Leaving in a minute') warnedAt.push(world.clock.now - Date.parse(String(spec.starts_at)));
      return true;
    });
    page.mockImplementation(async () => ({ open: async () => fake, close: async () => undefined }));
    const { view, sinceStart } = await run(world, spec);
    expect(view).toMatchObject({ state: 'LEFT', reason_code: 'SILENCE', reason: 'The call was silent for too long' });
    expect(warnedAt).toHaveLength(1);
    expect(sinceStart - (warnedAt[0] as number)).toBeGreaterThanOrEqual(MINUTE - LOOK);
    expect(sinceStart - (warnedAt[0] as number)).toBeLessThanOrEqual(MINUTE + LOOK);
    expect(sinceStart).toBeGreaterThanOrEqual(15 * MINUTE - LOOK);
    expect(sinceStart).toBeLessThan(15 * MINUTE + 2 * LOOK);
  });

  it('starts over, and warns again, when someone speaks', async () => {
    const world = harness([]);
    world.audio.heard = QUIET;
    const fake = new FakeMeetPage(talking);
    fake.onLook = (turn) => {
      // Ten quiet minutes, one word, then quiet again.
      world.audio.heard = turn === 120 ? { seconds: 5, quietSeconds: 0, loud: true } : QUIET;
    };
    world.launch.mockImplementation(async () => ({ open: async () => fake, close: async () => undefined }));
    const { view, sinceStart } = await run(world, meeting(world, { silence_minutes: 15, silence_message: '' }));
    expect(view.reason_code).toBe('SILENCE');
    expect(sinceStart).toBeGreaterThan(23 * MINUTE);
    // An empty message is not posted; the consent line still was.
    expect(fake.sendChat.mock.calls).toEqual([[SPEC.consent_message]]);
  });

  it('does not count the quiet before the meeting time', async () => {
    const world = harness([new FakeMeetPage(talking)]);
    world.audio.heard = QUIET;
    const { view, sinceStart } = await run(world, meeting(world, { silence_minutes: 2, starts_at: new Date(world.clock.now + 10 * MINUTE).toISOString() }));
    expect(view.reason_code).toBe('SILENCE');
    expect(sinceStart).toBeGreaterThanOrEqual(2 * MINUTE - LOOK);
  });

  it('is left alone when the rule is off', async () => {
    const world = harness([new FakeMeetPage(talking)]);
    world.audio.heard = QUIET;
    const { view } = await run(world, meeting(world, { silence_minutes: 0, max_minutes: 30 }));
    expect(view.reason_code).toBe('MAX_MINUTES');
  });
});

describe('waiting to be let in', () => {
  it('counts the 15 minutes from the meeting time, not from asking', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN, WAITING))]);
    const { view, sinceStart } = await run(world, meeting(world));
    expect(view).toMatchObject({ state: 'FAILED', reason_code: 'ADMISSION_TIMEOUT' });
    expect(sinceStart).toBeGreaterThanOrEqual(15 * MINUTE);
    expect(sinceStart).toBeLessThan(15 * MINUTE + 2 * LOOK);
  });

  it('still waits a moment when the bot asked after that time', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN, WAITING))]);
    const started = world.clock.now;
    const { view } = await run(world, meeting(world, { starts_at: new Date(world.clock.now - 60 * MINUTE).toISOString() }));
    expect(view.reason_code).toBe('ADMISSION_TIMEOUT');
    // TEST_TIMING.lateGraceMs after asking.
    expect(world.clock.now - started).toBeGreaterThanOrEqual(MINUTE);
    expect(world.clock.now - started).toBeLessThan(MINUTE + 5_000);
  });
});
