import { writeFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { segmentPath } from '../../src/audio/segments.ts';
import { FAILURE_MESSAGES } from '../../src/errors.ts';
import type { MeetBrowser } from '../../src/meet/driver.ts';
import { MeetingSession, type SessionState } from '../../src/sessions/session.ts';
import type { SessionSpec } from '../../src/sessions/spec.ts';
import {
  FakeMeetPage,
  LOADING,
  PRE_JOIN,
  SPEC,
  WAITING,
  harness,
  inCall,
  screen,
  sequence,
  tempDir,
  wavBytes,
  type Harness,
} from '../helpers/meet.ts';
import { entries, operations } from '../helpers/quiet.ts';

async function run(world: Harness, spec: Partial<SessionSpec> = {}): Promise<MeetingSession> {
  const session = new MeetingSession({ ...SPEC, ...spec }, await tempDir(), world.deps);
  session.start();
  await session.done;
  return session;
}

/** A page that shows these screens and asks the session to leave on the given look. */
function leavingPage(session: () => MeetingSession, onTurn: number, ...screens: Parameters<typeof sequence>): FakeMeetPage {
  const page = new FakeMeetPage(sequence(...screens));
  page.onLook = (turn) => {
    if (turn === onTurn) session().leave().catch(() => undefined);
  };
  return page;
}

describe('a call that goes well', () => {
  it('joins, records only after admission, posts the consent message and leaves when asked', async () => {
    let session: MeetingSession | undefined;
    const states: [SessionState, number][] = [];
    const page = leavingPage(() => session as MeetingSession, 5, LOADING, PRE_JOIN, WAITING, inCall(3), inCall(3), inCall(3));
    const world = harness([page]);
    const look = page.onLook;
    page.onLook = (turn) => {
      states.push([(session as MeetingSession).state, world.capture.mock.calls.length]);
      look(turn);
    };
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    expect(session.state).toBe('LAUNCHING');
    session.start();
    session.start();
    await session.done;

    expect(states.slice(0, 4)).toEqual([
      ['JOINING', 0],
      ['JOINING', 0],
      ['JOINING', 0],
      ['WAITING_ADMISSION', 0],
    ]);
    expect(states.slice(4)).toEqual([
      ['IN_MEETING', 1],
      ['IN_MEETING', 1],
    ]);
    expect(world.launch).toHaveBeenCalledTimes(1);
    expect(world.launch).toHaveBeenCalledWith('notetaker_sess_001');
    expect(world.browsers[0]?.open).toHaveBeenCalledWith(SPEC.meeting_url);
    expect(page.prepare).toHaveBeenCalled();
    expect(page.askToJoin).toHaveBeenCalledWith('Duncit Notetaker');
    expect(world.capture).toHaveBeenCalledWith('notetaker_sess_001.monitor', session.dir, 60);
    expect(page.sendChat).toHaveBeenCalledWith(SPEC.consent_message);
    expect(page.leave).toHaveBeenCalledTimes(1);
    expect(world.captures[0]?.stop).toHaveBeenCalled();
    expect(world.browsers[0]?.close).toHaveBeenCalled();
    expect(world.sinks.remove).toHaveBeenCalledWith({ name: 'notetaker_sess_001', module: '42' });

    const view = await session.view();
    expect(view).toMatchObject({ id: 'sess_001', state: 'LEFT', reason_code: 'LEAVE_REQUESTED', reason: 'The notetaker was asked to leave', participants: 2 });
    expect(view.admitted_at).not.toBeNull();
    expect(view.ended_at).not.toBeNull();
    expect(session.finished).toBe(true);
    expect(operations()).toEqual(expect.arrayContaining(['session.start', 'session.admitted', 'consent.posted', 'session.end']));
    // The invite's query string never reaches the log.
    expect(entries().find((entry) => entry.operation === 'session.start')?.meeting).toBe('https://meet.google.com/abc-defg-hij');
  });

  it('presses "Ask to join" again only after a pause, and gives up after the last try', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN));
    const world = harness([page]);
    const session = await run(world);
    expect(page.askToJoin).toHaveBeenCalledTimes(2);
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'INTERNAL', reason: 'Google Meet did not take the request to join' });
  });

  it('counts the wait for admission from the waiting room when the ask itself failed', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, WAITING, inCall(2)));
    page.askToJoin.mockRejectedValueOnce(new Error('detached'));
    let session: MeetingSession | undefined;
    page.onLook = (turn) => {
      if (turn === 3) session?.leave().catch(() => undefined);
    };
    const world = harness([page]);
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    session.start();
    await session.done;
    expect(operations()).toContain('session.ask_failed');
    expect(session.state).toBe('LEFT');
  });
});

describe('a call it cannot join', () => {
  it.each([
    ['INVALID_LINK', 'Check your meeting code'],
    ['NOT_ALLOWED', 'You can’t join this video call'],
    ['LOGIN_EXPIRED', 'Sign in to join this meeting'],
    ['DENIED', 'Someone in the call denied your request'],
    ['VERIFICATION_REQUIRED', 'Our systems have detected unusual traffic'],
  ])('fails with %s, records nothing and releases everything', async (code, text) => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, WAITING, screen(text)));
    const world = harness([page]);
    const session = await run(world);
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: code, reason: FAILURE_MESSAGES[code as keyof typeof FAILURE_MESSAGES], admitted_at: null });
    expect(world.capture).not.toHaveBeenCalled();
    expect(page.leave).not.toHaveBeenCalled();
    expect(world.browsers[0]?.close).toHaveBeenCalled();
    expect(world.sinks.remove).toHaveBeenCalled();
  });

  it('never presses anything on a verification page', async () => {
    const page = new FakeMeetPage(sequence({ ...PRE_JOIN, text: 'Please verify you’re a human' }));
    const session = await run(harness([page]));
    expect(session.state).toBe('FAILED');
    expect(page.askToJoin).not.toHaveBeenCalled();
    expect(page.prepare).not.toHaveBeenCalled();
  });

  it('fails with MEETING_ENDED when the call ends before admission', async () => {
    const session = await run(harness([new FakeMeetPage(sequence(PRE_JOIN, WAITING, screen('The call ended')))]));
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'MEETING_ENDED' });
  });

  it('gives up waiting for admission after admission_timeout_seconds', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN, WAITING))]);
    const started = world.clock.now;
    const session = await run(world, { admission_timeout_seconds: 120 });
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'ADMISSION_TIMEOUT' });
    expect(world.clock.now - started).toBeGreaterThanOrEqual(120_000);
    expect(world.clock.now - started).toBeLessThan(125_000);
  });

  it('fails when Meet never shows its join screen', async () => {
    const session = await run(harness([new FakeMeetPage(sequence(LOADING))]));
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'INTERNAL', reason: 'Google Meet did not show its join screen in time' });
  });

  it('fails with BROWSER_CRASHED when the page dies while joining', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN));
    page.onLook = () => {
      page.gone = true;
    };
    const session = await run(harness([page]));
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'BROWSER_CRASHED' });
  });

  it('stops joining when asked to leave, without recording', async () => {
    let session: MeetingSession | undefined;
    const page = leavingPage(() => session as MeetingSession, 2, PRE_JOIN, WAITING);
    const world = harness([page]);
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    session.start();
    await session.done;
    expect(await session.view()).toMatchObject({ state: 'LEFT', reason_code: 'LEAVE_REQUESTED', admitted_at: null });
    expect(world.capture).not.toHaveBeenCalled();
    expect(page.leave).not.toHaveBeenCalled();
  });
});

describe('a browser that does not start', () => {
  it('fails as INTERNAL when the launch fails', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN))]);
    world.launch.mockRejectedValueOnce(new Error('no chromium'));
    const session = await run(world);
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'INTERNAL', reason: FAILURE_MESSAGES.INTERNAL });
    expect(operations()).toContain('session.error');
  });

  it('closes a browser that starts after the deadline', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN))], { launchMs: 10 });
    const late = { open: vi.fn(), close: vi.fn(async () => undefined) };
    world.launch.mockImplementationOnce(
      () =>
        new Promise<MeetBrowser>((resolve) => {
          setTimeout(() => resolve(late), 30);
        }),
    );
    const session = await run(world);
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'INTERNAL', reason: 'The browser did not start in time' });
    await vi.waitFor(() => expect(late.close).toHaveBeenCalled());
  });

  it('fails when Meet does not open in time', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN))], { launchMs: 10 });
    world.launch.mockImplementationOnce(async () => ({ open: () => new Promise(() => undefined), close: vi.fn(async () => undefined) }));
    const session = await run(world);
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason: 'Google Meet did not open in time' });
  });

  it('fails as INTERNAL when PulseAudio cannot make the sink', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN))]);
    world.sinks.create.mockRejectedValueOnce(new Error('pactl failed'));
    const session = await run(world);
    expect(session.state).toBe('FAILED');
    expect(world.launch).not.toHaveBeenCalled();
    expect(world.sinks.remove).not.toHaveBeenCalled();
  });
});

describe('leaving on its own', () => {
  it('leaves at max_minutes', async () => {
    const world = harness([new FakeMeetPage(sequence(PRE_JOIN, inCall(4)))]);
    const session = await run(world, { max_minutes: 5 });
    const view = await session.view();
    expect(view).toMatchObject({ state: 'LEFT', reason_code: 'MAX_MINUTES', reason: 'The notetaker reached its time limit' });
    expect(Date.parse(String(view.ended_at)) - Date.parse(String(view.admitted_at))).toBeGreaterThanOrEqual(5 * 60_000);
  });

  it('leaves after being alone for alone_minutes, and only then', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(1), inCall(1), inCall(1), inCall(3), inCall(null), inCall(1)));
    const world = harness([page]);
    const session = await run(world, { alone_minutes: 1 });
    expect(await session.view()).toMatchObject({ state: 'LEFT', reason_code: 'ALONE', reason: 'Everyone else left the call', participants: 0 });
    // Alone, then company (which resets the count), then unknown, then alone for a whole minute.
    expect(page.turns).toBe(7 + 12);
  });

  it('leaves when the meeting ends after admission, pressing Leave on the way out', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), screen('You’ve been removed from the meeting')));
    const world = harness([page]);
    const session = await run(world);
    expect(await session.view()).toMatchObject({ state: 'LEFT', reason_code: 'MEETING_ENDED' });
    expect(page.leave).toHaveBeenCalledTimes(1);
  });

  it('fails with CAPTURE_FAILED when ffmpeg stops on its own', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2)));
    const world = harness([page]);
    page.onLook = (turn) => {
      if (turn !== 2) return;
      (world.captures[0] as { running: boolean }).running = false;
      page.gone = true;
    };
    const session = await run(world);
    expect(await session.view()).toMatchObject({ state: 'FAILED', reason_code: 'CAPTURE_FAILED' });
    expect(page.leave).not.toHaveBeenCalled();
  });
});

describe('the consent message', () => {
  it('is not posted when there is none', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), screen('The call ended')));
    await run(harness([page]), { consent_message: '' });
    expect(page.sendChat).not.toHaveBeenCalled();
  });

  it.each([
    ['the chat cannot be found', (page: FakeMeetPage) => page.sendChat.mockResolvedValue(false), 'consent.not_posted'],
    ['posting it fails', (page: FakeMeetPage) => page.sendChat.mockRejectedValue(new Error('detached')), 'consent.failed'],
    ['posting it hangs', (page: FakeMeetPage) => page.sendChat.mockReturnValue(new Promise<boolean>(() => undefined)), 'consent.failed'],
  ])('is logged, and the call goes on, when %s', async (_what, breakIt, operation) => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), screen('The call ended')));
    breakIt(page);
    const session = await run(harness([page], { stepMs: 10 }));
    expect(operations()).toContain(operation);
    expect(session.state).toBe('LEFT');
  });
});

describe('a browser that crashes in the call', () => {
  it('rejoins and keeps the same recording running', async () => {
    let session: MeetingSession | undefined;
    const first = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), inCall(2)));
    first.onLook = (turn) => {
      if (turn === 2) first.gone = true;
    };
    const states: SessionState[] = [];
    const second = leavingPage(() => session as MeetingSession, 3, LOADING, PRE_JOIN, WAITING, inCall(2));
    const look = second.onLook;
    second.onLook = (turn) => {
      states.push((session as MeetingSession).state);
      look(turn);
    };
    const world = harness([first, second]);
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    session.start();
    await session.done;
    expect(world.launch).toHaveBeenCalledTimes(2);
    expect(world.browsers[0]?.close).toHaveBeenCalled();
    expect(world.capture).toHaveBeenCalledTimes(1);
    expect(world.sinks.create).toHaveBeenCalledTimes(1);
    expect(states.every((state) => state === 'IN_MEETING')).toBe(true);
    expect(second.askToJoin).toHaveBeenCalled();
    expect(session.state).toBe('LEFT');
    expect(operations()).toContain('session.rejoin');
  });

  it('rejoins when the call has looked like something else for too long', async () => {
    let session: MeetingSession | undefined;
    const first = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), LOADING));
    const second = leavingPage(() => session as MeetingSession, 1, inCall(2));
    const world = harness([first, second], { lostGraceMs: 15_000 });
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    session.start();
    await session.done;
    expect(world.launch).toHaveBeenCalledTimes(2);
    // Join screen, in the call, then three looks 5 s apart that are not the call: at 15 s it rejoins.
    expect(first.turns).toBe(5);
    expect(session.state).toBe('LEFT');
  });

  it('fails with BROWSER_CRASHED after two failed rejoins, keeping what it recorded', async () => {
    const first = new FakeMeetPage(sequence(PRE_JOIN, inCall(2)));
    first.onLook = (turn) => {
      if (turn === 1) first.gone = true;
    };
    const world = harness([first]);
    world.launch.mockImplementation(async () => {
      if (world.browsers.length > 0) throw new Error('chromium crashed again');
      const { FakeBrowser } = await import('../helpers/meet.ts');
      const browser = new FakeBrowser(first);
      world.browsers.push(browser);
      return browser;
    });
    const dir = await tempDir();
    const session = new MeetingSession(SPEC, dir, world.deps);
    await writeFile(segmentPath(dir, 0), wavBytes(60));
    await writeFile(segmentPath(dir, 1), wavBytes(10));
    session.start();
    await session.done;
    expect(world.launch).toHaveBeenCalledTimes(3);
    expect(operations().filter((operation) => operation === 'session.rejoin_failed')).toHaveLength(2);
    const view = await session.view();
    expect(view).toMatchObject({ state: 'FAILED', reason_code: 'BROWSER_CRASHED', recorded_seconds: 70 });
    expect(view.segments.map((segment) => segment.ready)).toEqual([true, true]);
    expect(first.leave).not.toHaveBeenCalled();
  });

  it('stops rejoining when asked to leave meanwhile', async () => {
    let session: MeetingSession | undefined;
    const first = new FakeMeetPage(sequence(PRE_JOIN, inCall(2)));
    first.onLook = (turn) => {
      if (turn === 1) first.gone = true;
    };
    const world = harness([first]);
    world.launch.mockImplementation(async () => {
      if (world.browsers.length > 0) session?.leave().catch(() => undefined);
      const { FakeBrowser } = await import('../helpers/meet.ts');
      const browser = new FakeBrowser(first);
      world.browsers.push(browser);
      return browser;
    });
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    session.start();
    await session.done;
    expect(await session.view()).toMatchObject({ state: 'LEFT', reason_code: 'LEAVE_REQUESTED' });
  });
});

describe('cleaning up', () => {
  it('logs what could not be released, and still ends', async () => {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2), inCall(2)));
    const world = harness([page], { stepMs: 10 });
    let session: MeetingSession | undefined;
    page.onLook = (turn) => {
      if (turn === 2) session?.leave().catch(() => undefined);
    };
    page.leave.mockRejectedValue(new Error('detached'));
    world.sinks.remove.mockRejectedValue(new Error('pactl failed'));
    world.launch.mockImplementation(async () => {
      const { FakeBrowser } = await import('../helpers/meet.ts');
      const browser = new FakeBrowser(page);
      browser.close.mockReturnValue(new Promise(() => undefined));
      world.browsers.push(browser);
      return browser;
    });
    session = new MeetingSession(SPEC, await tempDir(), world.deps);
    session.start();
    await session.done;
    expect(session.state).toBe('LEFT');
    expect(operations()).toEqual(expect.arrayContaining(['session.leave_failed', 'session.browser_close_failed', 'session.sink_remove_failed']));
  });
});

describe('segments', () => {
  async function recording(): Promise<{ session: MeetingSession; world: Harness }> {
    const page = new FakeMeetPage(sequence(PRE_JOIN, inCall(2)));
    const world = harness([page]);
    const session = new MeetingSession(SPEC, await tempDir(), world.deps);
    const advance = world.deps.sleep;
    // Stays in the call until the test is done with it.
    world.deps.sleep = async (ms, signal) => {
      if (session.state !== 'IN_MEETING') return advance(ms, signal);
      await new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => resolve());
      });
    };
    session.start();
    await vi.waitFor(() => expect(session.state).toBe('IN_MEETING'));
    return { session, world };
  }

  it('lists nothing before anything is recorded', async () => {
    const session = new MeetingSession(SPEC, await tempDir(), harness([]).deps);
    await session.done;
    expect(await session.view()).toMatchObject({ state: 'LAUNCHING', recorded_seconds: 0, segments: [], admitted_at: null, ended_at: null, participants: null });
  });

  it('serves only finished segments, and counts deleted ones in the recorded time', async () => {
    const { session } = await recording();
    await writeFile(segmentPath(session.dir, 0), wavBytes(60));
    await writeFile(segmentPath(session.dir, 1), wavBytes(5));
    expect((await session.view()).segments.map((segment) => segment.ready)).toEqual([true, false]);
    expect(await session.segment(0)).toMatchObject({ index: 0, seconds: 60, ready: true, file: segmentPath(session.dir, 0) });
    await expect(session.segment(1)).rejects.toMatchObject({ code: 'NOT_READY', status: 409 });
    await expect(session.segment(9)).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    await expect(session.deleteSegment(1)).rejects.toMatchObject({ code: 'NOT_READY' });

    await Promise.all([session.deleteSegment(0), session.deleteSegment(0)]);
    const view = await session.view();
    expect(view.segments.map((segment) => segment.index)).toEqual([1]);
    expect(view.recorded_seconds).toBe(65);
    await expect(session.deleteSegment(0)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await session.leave();
    expect((await session.view()).segments).toEqual([{ index: 1, seconds: 5, bytes: 44 + 160_000, ready: true }]);
  });
});
