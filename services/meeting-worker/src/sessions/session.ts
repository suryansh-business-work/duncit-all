import { rm } from 'node:fs/promises';
import type { Heard } from '../audio/level.ts';
import { monitorOf, type Sink, type Sinks } from '../audio/pulse.ts';
import type { Capture, StartCapture } from '../audio/capture.ts';
import { listSegments, segmentPath, type SegmentInfo } from '../audio/segments.ts';
import { FAILURE_MESSAGES, MeetFailure, conflict, notFound } from '../errors.ts';
import { errorName, log, safeUrl } from '../log.ts';
import { classifyPage, type PageState } from '../meet/classify.ts';
import type { LaunchMeetBrowser, MeetBrowser, MeetPage } from '../meet/driver.ts';
import { withTimeout } from '../util/time.ts';
import type { SessionSpec } from './spec.ts';
import type { Timing } from './timing.ts';

/**
 * One notetaker in one call: LAUNCHING → JOINING → WAITING_ADMISSION →
 * IN_MEETING → LEFT, or FAILED with a reason code. Audio is recorded only
 * after a person in the call let the notetaker in.
 */

export type SessionState = 'LAUNCHING' | 'JOINING' | 'WAITING_ADMISSION' | 'IN_MEETING' | 'LEFT' | 'FAILED';
export type LeaveCode = 'LEAVE_REQUESTED' | 'MAX_MINUTES' | 'ALONE' | 'NOBODY_CAME' | 'SILENCE' | 'MEETING_ENDED';

const LEAVE_MESSAGES: Readonly<Record<LeaveCode, string>> = {
  LEAVE_REQUESTED: 'The notetaker was asked to leave',
  MAX_MINUTES: 'The notetaker reached its time limit',
  ALONE: 'Everyone else left the call',
  NOBODY_CAME: 'Nobody else joined the call',
  SILENCE: 'The call was silent for too long',
  MEETING_ENDED: 'The meeting ended',
};

export interface SessionDeps {
  launch: LaunchMeetBrowser;
  sinks: Sinks;
  capture: StartCapture;
  /** Follows what a session's folder records. */
  listen: (dir: string) => () => Promise<Heard>;
  /** Told why each session ended. */
  report?: (code: string) => void;
  now: () => number;
  /** Waits, and returns early once the signal fires. */
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  timing: Timing;
}

export interface SessionView {
  id: string;
  state: SessionState;
  reason_code: string | null;
  reason: string | null;
  participants: number | null;
  started_at: string;
  admitted_at: string | null;
  ended_at: string | null;
  recorded_seconds: number;
  segments: SegmentInfo[];
}

interface Outcome {
  state: 'LEFT' | 'FAILED';
  code: string;
  message: string;
}

interface JoinAttempt {
  startedAt: number;
  askedAt: number | null;
  lastAskAt: number | null;
  asks: number;
}

interface Watch {
  aloneSince: number | null;
  lostSince: number | null;
  /** Someone else has been in the call. */
  company: boolean;
  quietSeconds: number;
  warned: boolean;
}

const left = (code: LeaveCode): Outcome => ({ state: 'LEFT', code, message: LEAVE_MESSAGES[code] });
const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
const timedOut = (): Error => Object.assign(new Error('Timed out'), { name: 'TimeoutError' });

export class MeetingSession {
  readonly spec: SessionSpec;
  readonly dir: string;
  readonly startedAt: number;
  private readonly deps: SessionDeps;
  private current: SessionState = 'LAUNCHING';
  private reasonCode: string | null = null;
  private reason: string | null = null;
  private participants: number | null = null;
  private admittedAt: number | null = null;
  private endedAtMs: number | null = null;
  private deletedSeconds = 0;
  private readonly deleted = new Set<number>();
  private rejoins = 0;
  private leaveRequested = false;
  private readonly stopper = new AbortController();
  private sinkName = '';
  private sink: Sink | null = null;
  private browser: MeetBrowser | null = null;
  private page: MeetPage | null = null;
  private capture: Capture | null = null;
  private running: Promise<void> | null = null;

  constructor(spec: SessionSpec, dir: string, deps: SessionDeps) {
    this.spec = spec;
    this.dir = dir;
    this.deps = deps;
    this.startedAt = deps.now();
  }

  get id(): string {
    return this.spec.id;
  }

  get state(): SessionState {
    return this.current;
  }

  get endedAt(): number | null {
    return this.endedAtMs;
  }

  get finished(): boolean {
    return this.current === 'LEFT' || this.current === 'FAILED';
  }

  /** Resolves once the session ended and everything it held is released. Never rejects. */
  get done(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  start(): void {
    this.running ??= this.run();
  }

  /** Leaves the call (or stops joining it) and waits until the last segment is written. */
  async leave(): Promise<void> {
    this.leaveRequested = true;
    this.stopper.abort();
    await this.done;
  }

  private async run(): Promise<void> {
    let outcome: Outcome;
    try {
      outcome = await this.attend();
    } catch (error) {
      outcome = this.failureOf(error);
    }
    await this.cleanUp();
    this.current = outcome.state;
    this.reasonCode = outcome.code;
    this.reason = outcome.message;
    this.endedAtMs = this.deps.now();
    log.info('session.end', { session: this.id, state: outcome.state, code: outcome.code });
    this.deps.report?.(outcome.code);
  }

  private failureOf(error: unknown): Outcome {
    if (error instanceof MeetFailure) return { state: 'FAILED', code: error.code, message: error.message };
    log.warn('session.error', { session: this.id, name: errorName(error) });
    return { state: 'FAILED', code: 'INTERNAL', message: FAILURE_MESSAGES.INTERNAL };
  }

  private async attend(): Promise<Outcome> {
    log.info('session.start', { session: this.id, meeting: safeUrl(this.spec.meeting_url) });
    this.sink = await this.deps.sinks.create(this.id);
    this.sinkName = this.sink.name;
    const page = await this.join();
    if (!page) return left('LEAVE_REQUESTED');
    this.admittedAt = this.deps.now();
    this.current = 'IN_MEETING';
    log.info('session.admitted', { session: this.id });
    const capture = this.deps.capture(monitorOf(this.sink), this.dir, this.spec.segment_seconds);
    this.capture = capture;
    await this.post(page, this.spec.consent_message, 'consent');
    return left(await this.stay(page, capture));
  }

  /** Before admission the state shows the step; a rejoin later keeps saying IN_MEETING. */
  private setPhase(state: SessionState): void {
    if (this.admittedAt === null) this.current = state;
  }

  private async openBrowser(): Promise<MeetPage> {
    const { timing } = this.deps;
    this.setPhase('LAUNCHING');
    const launching = this.deps.launch(this.sinkName);
    const browser = await withTimeout(launching, timing.launchMs, () => new MeetFailure('INTERNAL', 'The browser did not start in time')).catch(
      async (error: unknown) => {
        // A browser that starts after the deadline must not outlive it.
        launching.then((late) => late.close()).catch(() => undefined);
        throw error;
      },
    );
    this.browser = browser;
    const page = await withTimeout(browser.open(this.spec.meeting_url), timing.launchMs, () => new MeetFailure('INTERNAL', 'Google Meet did not open in time'));
    this.page = page;
    this.setPhase('JOINING');
    return page;
  }

  /** The admitted page, or null when asked to leave first. */
  private async join(): Promise<MeetPage | null> {
    const page = await this.openBrowser();
    const attempt: JoinAttempt = { startedAt: this.deps.now(), askedAt: null, lastAskAt: null, asks: 0 };
    while (!this.leaveRequested) {
      if (page.gone) throw new MeetFailure('BROWSER_CRASHED');
      const view = classifyPage(await page.snapshot());
      if (view.kind === 'IN_MEETING') return page;
      await this.onJoinView(view, page, attempt);
      this.checkJoinDeadline(attempt);
      await this.deps.sleep(this.deps.timing.joinPollMs, this.stopper.signal);
    }
    return null;
  }

  private async onJoinView(view: PageState, page: MeetPage, attempt: JoinAttempt): Promise<void> {
    switch (view.kind) {
      case 'FAILED':
        throw new MeetFailure(view.code);
      case 'ENDED':
        throw new MeetFailure('MEETING_ENDED');
      case 'WAITING':
        this.setPhase('WAITING_ADMISSION');
        attempt.askedAt ??= this.deps.now();
        return;
      case 'PRE_JOIN':
        await this.askToJoin(page, attempt);
        return;
      default:
    }
  }

  private async askToJoin(page: MeetPage, attempt: JoinAttempt): Promise<void> {
    const { timing } = this.deps;
    const now = this.deps.now();
    if (attempt.lastAskAt !== null && now - attempt.lastAskAt < timing.askRetryMs) return;
    if (attempt.asks >= timing.maxAsks) throw new MeetFailure('INTERNAL', 'Google Meet did not take the request to join');
    attempt.asks += 1;
    attempt.lastAskAt = now;
    await page.prepare();
    const asked = await page.askToJoin(this.spec.display_name).catch((error: unknown) => {
      log.warn('session.ask_failed', { session: this.id, name: errorName(error) });
      return false;
    });
    if (asked) attempt.askedAt ??= now;
  }

  private checkJoinDeadline(attempt: JoinAttempt): void {
    const now = this.deps.now();
    if (attempt.askedAt !== null) {
      if (now >= this.admissionDeadline(attempt.askedAt)) throw new MeetFailure('ADMISSION_TIMEOUT');
      return;
    }
    if (now - attempt.startedAt >= this.deps.timing.joinScreenMs) throw new MeetFailure('INTERNAL', 'Google Meet did not show its join screen in time');
  }

  /** When the meeting is due; without a time from the server, when the worker was asked. */
  private get meetingStart(): number {
    return this.spec.starts_at ? Date.parse(this.spec.starts_at) : this.startedAt;
  }

  /** The host is waited for from the meeting time, not from when the notetaker knocked early. */
  private admissionDeadline(askedAt: number): number {
    const patience = this.spec.admission_timeout_seconds * 1000;
    if (!this.spec.starts_at) return askedAt + patience;
    return Math.max(this.meetingStart + patience, askedAt + this.deps.timing.lateGraceMs);
  }

  /** Best effort: a message that cannot be posted is logged, and the call goes on. */
  private async post(page: MeetPage, message: string, what: 'consent' | 'silence_warning'): Promise<void> {
    if (!message) return;
    const posted = await withTimeout(page.sendChat(message), this.deps.timing.stepMs, timedOut).catch((error: unknown) => {
      log.warn(`${what}.failed`, { session: this.id, name: errorName(error) });
      return false;
    });
    if (posted) log.info(`${what}.posted`, { session: this.id });
    else log.warn(`${what}.not_posted`, { session: this.id });
  }

  private async stay(admitted: MeetPage, capture: Capture): Promise<LeaveCode> {
    const watch: Watch = { aloneSince: null, lostSince: null, company: false, quietSeconds: 0, warned: false };
    const listen = this.deps.listen(this.dir);
    let page = admitted;
    for (;;) {
      const ending = this.endingReason();
      if (ending) return ending;
      if (!capture.running) throw new MeetFailure('CAPTURE_FAILED');
      if (page.gone || this.lostTooLong(watch)) {
        page = await this.rejoin(page);
        watch.lostSince = null;
        continue;
      }
      const heard = await listen();
      const code = this.read(classifyPage(await page.snapshot()), watch, heard) ?? (await this.silence(page, watch, heard));
      if (code) return code;
      await this.deps.sleep(this.deps.timing.meetingPollMs, this.stopper.signal);
    }
  }

  private endingReason(): LeaveCode | null {
    if (this.leaveRequested) return 'LEAVE_REQUESTED';
    const inCall = this.deps.now() - Number(this.admittedAt);
    return inCall >= this.spec.max_minutes * 60_000 ? 'MAX_MINUTES' : null;
  }

  private lostTooLong(watch: Watch): boolean {
    return watch.lostSince !== null && this.deps.now() - watch.lostSince >= this.deps.timing.lostGraceMs;
  }

  private read(view: PageState, watch: Watch, heard: Heard): LeaveCode | null {
    const now = this.deps.now();
    if (view.kind === 'ENDED') return 'MEETING_ENDED';
    if (view.kind !== 'IN_MEETING') {
      watch.lostSince ??= now;
      return null;
    }
    watch.lostSince = null;
    this.participants = view.participants;
    this.countCompany(view.participants, watch, heard, now);
    return this.emptyCall(watch, now);
  }

  /** A count that cannot be read changes nothing by itself: only a voice says someone is there. */
  private countCompany(participants: number | null, watch: Watch, heard: Heard, now: number): void {
    if (participants === 0) {
      watch.aloneSince ??= now;
    } else if (participants !== null || heard.loud) {
      watch.aloneSince = null;
      watch.company = true;
    }
  }

  /** Waiting for a first person is patient; once everyone has gone it is not. */
  private emptyCall(watch: Watch, now: number): LeaveCode | null {
    const alone = this.spec.alone_minutes * 60_000;
    if (!watch.company) {
      const patience = (this.spec.wait_minutes ?? this.spec.alone_minutes) * 60_000;
      return now >= Math.max(this.meetingStart + patience, Number(this.admittedAt) + alone) ? 'NOBODY_CAME' : null;
    }
    return watch.aloneSince !== null && now - watch.aloneSince >= alone ? 'ALONE' : null;
  }

  /** Measured on the recording itself, from the meeting time on, with a warning in the chat first. */
  private async silence(page: MeetPage, watch: Watch, heard: Heard): Promise<LeaveCode | null> {
    const limit = this.spec.silence_minutes * 60;
    if (limit === 0 || this.deps.now() < this.meetingStart) return null;
    if (heard.loud) {
      watch.quietSeconds = heard.quietSeconds;
      watch.warned = false;
    } else {
      watch.quietSeconds += heard.seconds;
    }
    if (watch.quietSeconds >= limit) return 'SILENCE';
    if (!watch.warned && watch.quietSeconds >= limit - this.spec.silence_warning_minutes * 60) {
      watch.warned = true;
      await this.post(page, this.spec.silence_message, 'silence_warning');
    }
    return null;
  }

  /** A new browser into the same call; the recording keeps running meanwhile. */
  private async rejoin(stale: MeetPage): Promise<MeetPage> {
    while (this.rejoins < this.deps.timing.rejoinAttempts) {
      this.rejoins += 1;
      log.warn('session.rejoin', { session: this.id, attempt: this.rejoins });
      await this.closeBrowser();
      try {
        return (await this.join()) ?? stale;
      } catch (error) {
        log.warn('session.rejoin_failed', { session: this.id, name: errorName(error) });
      }
    }
    throw new MeetFailure('BROWSER_CRASHED');
  }

  private async settle(work: Promise<unknown>, operation: string): Promise<void> {
    await withTimeout(work, this.deps.timing.stepMs, timedOut).catch((error: unknown) => {
      log.warn(operation, { session: this.id, name: errorName(error) });
    });
  }

  private async closeBrowser(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    this.page = null;
    if (browser) await this.settle(browser.close(), 'session.browser_close_failed');
  }

  private async cleanUp(): Promise<void> {
    const page = this.page;
    if (this.admittedAt !== null && page && !page.gone) await this.settle(page.leave(), 'session.leave_failed');
    if (this.capture) await this.capture.stop();
    await this.closeBrowser();
    if (this.sink) await this.settle(this.deps.sinks.remove(this.sink), 'session.sink_remove_failed');
  }

  private recordingStopped(): boolean {
    return !this.capture?.running;
  }

  async view(): Promise<SessionView> {
    const segments = await listSegments(this.dir, this.recordingStopped());
    const recorded = segments.reduce((sum, segment) => sum + segment.seconds, this.deletedSeconds);
    return {
      id: this.id,
      state: this.current,
      reason_code: this.reasonCode,
      reason: this.reason,
      participants: this.participants,
      started_at: new Date(this.startedAt).toISOString(),
      admitted_at: iso(this.admittedAt),
      ended_at: iso(this.endedAtMs),
      recorded_seconds: Math.round(recorded * 10) / 10,
      segments,
    };
  }

  /** A finished segment and its file. */
  async segment(index: number): Promise<SegmentInfo & { file: string }> {
    const found = (await listSegments(this.dir, this.recordingStopped())).find((segment) => segment.index === index);
    if (!found) throw notFound('Segment');
    if (!found.ready) throw conflict('NOT_READY', 'This segment is still being recorded');
    return { ...found, file: segmentPath(this.dir, index) };
  }

  /** The server stored it: the worker's copy goes, its length still counts. */
  async deleteSegment(index: number): Promise<void> {
    const found = await this.segment(index);
    if (this.deleted.has(index)) return;
    this.deleted.add(index);
    await rm(found.file, { force: true });
    this.deletedSeconds += found.seconds;
  }
}
