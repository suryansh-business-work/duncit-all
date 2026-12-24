/**
 * Watch tracking, the pure half: what a heartbeat adds to a person's progress
 * on a video. The server never takes the client's word for completion and
 * never lets a beat claim more time than really passed.
 */
import { applyBeat, applyManual, earnsCompletion, emptyState, type BeatInput, type ProgressState } from '../../learningBeat';

const NOW = new Date('2026-12-24T10:00:00.000Z');
const after = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

const beat = (over: Partial<BeatInput> = {}): BeatInput => ({
  session_id: 'session-one',
  seq: 0,
  position_sec: 5,
  played_sec: 5,
  wall_sec: 5,
  speed: 1,
  ...over,
});

/** A beat that was applied: a replay here is a test failure. */
function apply(prev: ProgressState | null, input: BeatInput, duration: number, now = NOW) {
  const outcome = applyBeat(prev, input, duration, now);
  if (outcome.replay) throw new Error('the beat was taken for a replay');
  return outcome;
}

/** A person who has already played the first `seconds` of the video. */
const playedUpTo = (seconds: number): ProgressState => ({ ...emptyState(), ranges: [{ start: 0, end: seconds }], watched_sec: seconds, position_sec: seconds });

describe('applyBeat: the first beat', () => {
  it('records what was played, for how long, and opens the session', () => {
    const out = apply(null, beat(), 100);
    expect(out.state).toMatchObject({
      ranges: [{ start: 0, end: 5 }],
      watched_sec: 5,
      position_sec: 5,
      completed: false,
      watch_seconds: 5,
      wall_seconds: 5,
      speed_sum: 5,
      max_speed: 1,
      session_count: 1,
      skip_count: 0,
      first_watched_at: NOW,
      last_watched_at: NOW,
    });
    expect(out.state.sessions).toEqual([{ id: 'session-one', last_seq: 0, started_at: new Date(NOW.getTime() - 5000), wall_sum: 5 }]);
    expect(out.effect).toEqual({
      played_sec: 5,
      wall_sec: 5,
      fast_sec: 0,
      hidden_sec: 0,
      muted_sec: 0,
      skip_count: 0,
      skipped_sec: 0,
      speed_sum: 5,
      max_speed: 1,
      new_session: true,
      completed: false,
    });
    expect(out.earned).toBe(false);
  });

  it('does not change the state it was given', () => {
    const prev = emptyState();
    apply(prev, beat(), 100);
    expect(prev).toEqual(emptyState());
  });

  it('keeps a beat that played nothing from raising the top speed', () => {
    const out = apply(null, beat({ played_sec: 0, speed: 4, position_sec: 12 }), 100);
    expect(out.state).toMatchObject({ ranges: [], watched_sec: 0, position_sec: 12, max_speed: 0, speed_sum: 0 });
    expect(out.effect).toMatchObject({ played_sec: 0, max_speed: 0, speed_sum: 0 });
  });

  it('takes an empty beat (no time, no video) as nothing', () => {
    const out = apply(null, beat({ played_sec: 0, wall_sec: 0 }), 100);
    expect(out.effect).toMatchObject({ played_sec: 0, wall_sec: 0 });
    expect(out.state.watched_sec).toBe(0);
  });
});

describe('applyBeat: replays and later beats', () => {
  it('ignores a beat of a session it has already applied (a retry or a double send)', () => {
    const first = apply(null, beat(), 100);
    expect(applyBeat(first.state, beat(), 100, NOW)).toEqual({ replay: true });
  });

  it('ignores a beat older than the last one of its session', () => {
    const second = apply(apply(null, beat(), 100).state, beat({ seq: 1, position_sec: 10 }), 100, after(5));
    expect(applyBeat(second.state, beat({ seq: 0 }), 100, after(6))).toEqual({ replay: true });
    expect(applyBeat(second.state, beat({ seq: 1 }), 100, after(6))).toEqual({ replay: true });
  });

  it('adds the next beat of the session to the same ranges and session', () => {
    const first = apply(null, beat(), 100);
    const second = apply(first.state, beat({ seq: 1, position_sec: 10 }), 100, after(5));
    expect(second.state).toMatchObject({
      ranges: [{ start: 0, end: 10 }],
      watched_sec: 10,
      watch_seconds: 10,
      wall_seconds: 10,
      session_count: 1,
      first_watched_at: NOW,
      last_watched_at: after(5),
    });
    expect(second.state.sessions).toEqual([{ id: 'session-one', last_seq: 1, started_at: new Date(NOW.getTime() - 5000), wall_sum: 10 }]);
    expect(second.effect.new_session).toBe(false);
  });

  it('counts a second session of the same person as one more', () => {
    const first = apply(null, beat(), 100);
    const other = apply(first.state, beat({ session_id: 'session-two', position_sec: 3, played_sec: 3, wall_sec: 3 }), 100, after(60));
    expect(other.state.session_count).toBe(2);
    expect(other.state.sessions.map((session) => session.id)).toEqual(['session-one', 'session-two']);
    expect(other.effect.new_session).toBe(true);
  });

  it('counts a replayed stretch of the video once in the coverage but every time in the watch time', () => {
    const first = apply(null, beat({ position_sec: 10, played_sec: 10, wall_sec: 10 }), 100);
    const again = apply(first.state, beat({ session_id: 'session-two', position_sec: 10, played_sec: 10, wall_sec: 10 }), 100, after(30));
    expect(again.state.watched_sec).toBe(10);
    expect(again.state.watch_seconds).toBe(20);
  });

  it('keeps the ten newest sessions and drops the oldest', () => {
    const sessions = Array.from({ length: 10 }, (_, index) => ({ id: `session-${index}`, last_seq: 0, started_at: NOW, wall_sum: 0 }));
    const out = apply({ ...emptyState(), sessions, session_count: 10 }, beat({ session_id: 'session-new' }), 100);
    expect(out.state.sessions).toHaveLength(10);
    expect(out.state.sessions[0].id).toBe('session-1');
    expect(out.state.sessions[9].id).toBe('session-new');
    expect(out.state.session_count).toBe(11);
  });

  it('moves a known session to the newest place without counting it again', () => {
    const sessions = [0, 1, 2].map((index) => ({ id: `session-${index}`, last_seq: 0, started_at: new Date(NOW.getTime() - 60_000), wall_sum: 0 }));
    const out = apply({ ...emptyState(), sessions, session_count: 3 }, beat({ session_id: 'session-0', seq: 1 }), 100);
    expect(out.state.sessions.map((session) => session.id)).toEqual(['session-1', 'session-2', 'session-0']);
    expect(out.state.session_count).toBe(3);
  });
});

describe('applyBeat: the clock bounds what a beat may claim', () => {
  it('lets a beat claim at most the speed times the clock time it reports', () => {
    const out = apply(null, beat({ played_sec: 30, wall_sec: 5 }), 100);
    expect(out.effect.played_sec).toBe(6.25);
    expect(out.state.watch_seconds).toBe(6.25);
  });

  it('cuts a second beat that comes at once after a full one to what the clock allows', () => {
    const full = beat({ position_sec: 30, played_sec: 30, wall_sec: 30 });
    const first = apply(null, full, 600);
    expect(first.effect).toMatchObject({ played_sec: 30, wall_sec: 30 });
    const second = apply(first.state, { ...full, seq: 1, position_sec: 60 }, 600);
    expect(second.effect).toMatchObject({ played_sec: 10, wall_sec: 10 });
    expect(second.state).toMatchObject({ ranges: [{ start: 0, end: 30 }, { start: 50, end: 60 }], watched_sec: 40, wall_seconds: 40 });
  });

  it('gives nothing to a session that already claimed more time than has passed', () => {
    const session = { id: 'session-one', last_seq: 0, started_at: new Date(NOW.getTime() - 10_000), wall_sum: 100 };
    const out = apply({ ...emptyState(), sessions: [session] }, beat({ seq: 1 }), 100);
    expect(out.effect).toMatchObject({ played_sec: 0, wall_sec: 0 });
    expect(out.state.watched_sec).toBe(0);
  });
});

describe('applyBeat: speed, hidden tab and sound', () => {
  it('counts what is played faster than 2x as fast, and tracks the top speed', () => {
    const out = apply(null, beat({ speed: 3, played_sec: 15, wall_sec: 5, position_sec: 15 }), 100);
    expect(out.effect).toMatchObject({ played_sec: 15, fast_sec: 15, speed_sum: 45, max_speed: 3 });
    expect(out.state).toMatchObject({ fast_seconds: 15, speed_sum: 45, max_speed: 3 });
  });

  it('does not call exactly 2x fast', () => {
    const out = apply(null, beat({ speed: 2, played_sec: 10, wall_sec: 5, position_sec: 10 }), 100);
    expect(out.effect).toMatchObject({ played_sec: 10, fast_sec: 0 });
  });

  it('keeps the top speed of earlier beats', () => {
    const first = apply(null, beat({ speed: 3, played_sec: 15, wall_sec: 5, position_sec: 15 }), 100);
    const slow = apply(first.state, beat({ seq: 1, position_sec: 20 }), 100, after(5));
    expect(slow.state.max_speed).toBe(3);
  });

  it('counts the clock time of a hidden tab and of muted sound', () => {
    const hidden = apply(null, beat({ tab_hidden: true }), 100);
    expect(hidden.effect).toMatchObject({ hidden_sec: 5, muted_sec: 0 });
    expect(hidden.state).toMatchObject({ hidden_seconds: 5, muted_seconds: 0 });
    const muted = apply(null, beat({ muted: true }), 100);
    expect(muted.effect).toMatchObject({ hidden_sec: 0, muted_sec: 5 });
    const neither = apply(null, beat({ muted: null, tab_hidden: null }), 100);
    expect(neither.effect).toMatchObject({ hidden_sec: 0, muted_sec: 0 });
  });
});

describe('applyBeat: jumps', () => {
  it('counts a long jump forward as a skip of that many seconds and credits only what played after it', () => {
    const out = apply(null, beat({ position_sec: 205, seek_from_sec: 20, seek_to_sec: 200 }), 600);
    expect(out.state).toMatchObject({ ranges: [{ start: 200, end: 205 }], watched_sec: 5, skip_count: 1, skipped_sec: 180 });
    expect(out.effect).toMatchObject({ skip_count: 1, skipped_sec: 180 });
  });

  it('credits what played before the jump at the place it left', () => {
    const out = apply(null, beat({ position_sec: 203, seek_from_sec: 20, seek_to_sec: 200 }), 600);
    expect(out.state.ranges).toEqual([{ start: 18, end: 20 }, { start: 200, end: 203 }]);
    expect(out.state.watched_sec).toBe(5);
  });

  it('does not count a jump of ten seconds or less, or a jump back, as a skip', () => {
    const short = apply(null, beat({ position_sec: 30, seek_from_sec: 20, seek_to_sec: 30 }), 600);
    expect(short.state.skip_count).toBe(0);
    const back = apply(null, beat({ position_sec: 55, seek_from_sec: 100, seek_to_sec: 50 }), 600);
    expect(back.state).toMatchObject({ skip_count: 0, skipped_sec: 0, ranges: [{ start: 50, end: 55 }] });
  });

  it('counts a jump past the end only up to the end', () => {
    const out = apply(null, beat({ position_sec: 100, played_sec: 0, wall_sec: 0, seek_from_sec: 90, seek_to_sec: 400 }), 100);
    expect(out.state.skipped_sec).toBe(10);
  });

  it('adds every skip to the totals', () => {
    const first = apply(null, beat({ position_sec: 205, seek_from_sec: 20, seek_to_sec: 200 }), 600);
    const second = apply(first.state, beat({ seq: 1, position_sec: 355, seek_from_sec: 210, seek_to_sec: 350 }), 600, after(5));
    expect(second.state).toMatchObject({ skip_count: 2, skipped_sec: 320 });
  });
});

describe('applyBeat: the position', () => {
  it('stays inside the video', () => {
    const out = apply(null, beat({ position_sec: 150 }), 100);
    expect(out.state.position_sec).toBe(100);
    expect(out.state.ranges).toEqual([{ start: 95, end: 100 }]);
  });

  it('is kept as sent when the length of the video is not known', () => {
    const out = apply(null, beat({ position_sec: 5000, played_sec: 30, wall_sec: 30 }), 0);
    expect(out.state.position_sec).toBe(5000);
    expect(out.state.ranges).toEqual([{ start: 4970, end: 5000 }]);
  });
});

describe('applyBeat: completion is worked out here, never taken from the client', () => {
  const finishing = beat({ position_sec: 95, played_sec: 10, wall_sec: 10 });

  it('completes the video at 90 % of it played and says it was earned', () => {
    const out = apply(playedUpTo(85), finishing, 100);
    expect(out.state).toMatchObject({ completed: true, completed_at: NOW, completed_manual: false, watched_sec: 95 });
    expect(out.earned).toBe(true);
    expect(out.effect.completed).toBe(true);
  });

  it('does not complete it just below 90 %', () => {
    const out = apply(playedUpTo(75), beat({ position_sec: 89, played_sec: 14, wall_sec: 14 }), 100);
    expect(out.state.watched_sec).toBe(89);
    expect(out.state.completed).toBe(false);
    expect(out.earned).toBe(false);
  });

  it('completes it at 80 % when it was played to its end, and not otherwise', () => {
    const ended = apply(playedUpTo(72), beat({ position_sec: 82, played_sec: 10, wall_sec: 10, ended: true }), 100);
    expect(ended.state).toMatchObject({ watched_sec: 82, completed: true });
    const notEnded = apply(playedUpTo(72), beat({ position_sec: 82, played_sec: 10, wall_sec: 10 }), 100);
    expect(notEnded.state.completed).toBe(false);
    const tooLittle = apply(playedUpTo(69), beat({ position_sec: 79, played_sec: 10, wall_sec: 10, ended: true }), 100);
    expect(tooLittle.state.completed).toBe(false);
  });

  it('never completes a video of unknown length', () => {
    const out = apply(null, beat({ position_sec: 600, played_sec: 30, wall_sec: 30, ended: true }), 0);
    expect(out.state.completed).toBe(false);
  });

  it('does not complete it by a jump to the end', () => {
    const out = apply(null, beat({ position_sec: 100, played_sec: 2, wall_sec: 2, seek_from_sec: 5, seek_to_sec: 98, ended: true }), 100);
    expect(out.state.completed).toBe(false);
    expect(out.state.skipped_sec).toBe(93);
  });

  it('stays completed, keeps the first completion time and earns it only once', () => {
    const first = apply(playedUpTo(85), finishing, 100);
    const next = apply(first.state, beat({ seq: 1, position_sec: 97, played_sec: 2, wall_sec: 2 }), 100, after(2));
    expect(next.state).toMatchObject({ completed: true, completed_at: NOW });
    expect(next.earned).toBe(false);
    expect(next.effect.completed).toBe(false);
  });

  it('turns a tick by hand into a completion earned by watching', () => {
    const ticked: ProgressState = { ...playedUpTo(85), completed: true, completed_manual: true, completed_at: new Date('2026-12-01T00:00:00.000Z') };
    const out = apply(ticked, finishing, 100);
    expect(out.earned).toBe(true);
    expect(out.state).toMatchObject({ completed: true, completed_manual: false, completed_at: NOW });
    expect(out.effect.completed).toBe(false);
  });

  it('leaves a tick by hand a tick while the watching does not reach the bar', () => {
    const ticked: ProgressState = { ...emptyState(), completed: true, completed_manual: true, completed_at: new Date('2026-12-01T00:00:00.000Z') };
    const out = apply(ticked, beat(), 100);
    expect(out.earned).toBe(false);
    expect(out.state).toMatchObject({ completed: true, completed_manual: true });
  });
});

describe('earnsCompletion', () => {
  it.each([
    [90, 100, false, true],
    [89.9, 100, false, false],
    [80, 100, true, true],
    [79.9, 100, true, false],
    [80, 100, false, false],
    [50, 0, true, false],
  ])('watched %s of %s (ended %s) gives %s', (watched, duration, ended, expected) => {
    expect(earnsCompletion(watched, duration, ended)).toBe(expected);
  });
});

describe('applyManual', () => {
  it('ticks a video by hand, marked as manual', () => {
    const out = applyManual(null, true, NOW);
    expect(out.kind).toBe('changed');
    expect(out.state).toMatchObject({ completed: true, completed_manual: true, completed_at: NOW });
  });

  it('changes nothing when the video is already completed', () => {
    const done = applyManual(null, true, NOW).state;
    expect(applyManual(done, true, after(10))).toEqual({ kind: 'same', state: done });
    expect(applyManual({ ...emptyState(), completed: true }, true, NOW).kind).toBe('same');
  });

  it('takes a tick by hand back', () => {
    const done = applyManual(null, true, NOW).state;
    const out = applyManual(done, false, after(10));
    expect(out.kind).toBe('changed');
    expect(out.state).toMatchObject({ completed: false, completed_manual: false, completed_at: null });
  });

  it('has nothing to take back on a video that is not completed', () => {
    expect(applyManual(null, false, NOW).kind).toBe('same');
  });

  it('never takes back a completion earned by watching', () => {
    const earned = apply(playedUpTo(85), beat({ position_sec: 95, played_sec: 10, wall_sec: 10 }), 100).state;
    const out = applyManual(earned, false, after(10));
    expect(out.kind).toBe('earned');
    expect(out.state).toBe(earned);
  });
});

describe('emptyState', () => {
  it('starts every person with their own lists', () => {
    expect(emptyState().ranges).not.toBe(emptyState().ranges);
    expect(emptyState().sessions).not.toBe(emptyState().sessions);
  });
});
