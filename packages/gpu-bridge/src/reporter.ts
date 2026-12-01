import { Stopped, delayFor, sleep } from './backoff.js';
import { JobGone, Unpaired } from './client.js';
import { t } from './copy.js';
import type { Progress } from './progress.js';
import type { Timings } from './timings.js';
import { messageOf, type Log } from './util.js';

export interface ReporterOptions {
  /** One report; answers whether the clip was cancelled. */
  send: (progress: Progress) => Promise<boolean>;
  onCancel: () => void;
  onGone: (gone: JobGone) => void;
  onUnpaired: () => void;
  timings: Timings;
  log: Log;
  now?: () => number;
}

/**
 * Tells the server how a clip is going: at once when the phase changes, every
 * couple of seconds while it samples, and every so often whatever happens,
 * because a report is also what keeps the job this computer's. One report at a
 * time, and a frame is sent once.
 */
export class Reporter {
  private latest: Progress | null = null;
  private sent: Progress | null = null;
  private sentAt = Number.NEGATIVE_INFINITY;
  private failures = 0;
  /** After a report that failed, the next is not tried before this. */
  private notBefore = 0;
  private readonly stop = new AbortController();
  private running: Promise<void> | null = null;

  constructor(private readonly options: ReporterOptions) {}

  update(progress: Progress): void {
    this.latest = progress;
  }

  start(first: Progress): void {
    this.latest = first;
    this.running = this.loop();
  }

  async close(): Promise<void> {
    this.stop.abort();
    await this.running;
  }

  private due(progress: Progress, now: number): boolean {
    if (now < this.notBefore) return false;
    const since = now - this.sentAt;
    if (!this.sent || this.sent.phase !== progress.phase || since >= this.options.timings.keepAliveMs) return true;
    const moved = this.sent.step !== progress.step || this.sent.queue_position !== progress.queue_position || this.sent.preview !== progress.preview;
    return moved && since >= this.options.timings.stepEveryMs;
  }

  private async report(progress: Progress, now: number): Promise<void> {
    const fresh = progress.preview !== this.sent?.preview && now - this.sentAt >= this.options.timings.stepEveryMs;
    this.sentAt = now;
    try {
      const cancelled = await this.options.send(fresh ? progress : { ...progress, preview: null });
      this.sent = fresh ? progress : { ...progress, preview: this.sent?.preview ?? null };
      this.failures = 0;
      if (cancelled) this.options.onCancel();
    } catch (error) {
      this.notBefore = now + delayFor(this.failures, { maxMs: 10_000, ...this.options.timings.backoff });
      this.failures += 1;
      this.refused(error);
    }
  }

  private refused(error: unknown): void {
    if (error instanceof JobGone) this.options.onGone(error);
    else if (error instanceof Unpaired) this.options.onUnpaired();
    else this.options.log(t('gpuBridge.log.progress', { reason: messageOf(error) }));
  }

  private async loop(): Promise<void> {
    const now = this.options.now ?? Date.now;
    try {
      for (;;) {
        const progress = this.latest;
        if (progress && this.due(progress, now())) await this.report(progress, now());
        await sleep(this.options.timings.tickMs, this.stop.signal);
      }
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
    }
  }
}
