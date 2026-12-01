import os from 'node:os';
import path from 'node:path';
import { Stopped, delayFor, sleep } from './backoff.js';
import { readCall, type ToolCall } from './call.js';
import { Unpaired, type DuncitClient } from './client.js';
import { t, type CopyKey } from './copy.js';
import { FrameSaver } from './frames.js';
import type { Probe } from './hardware.js';
import type { Identity } from './identity.js';
import { runJob, type Outcome } from './job.js';
import type { Journal } from './journal.js';
import type { Timings } from './timings.js';
import { messageOf, record, text, toMb, type Log } from './util.js';

/** The loop: say what this computer is, take a clip, render it, again. */

export interface BridgeDeps {
  client: DuncitClient;
  probe: Probe;
  identity: Pick<Identity, 'client_id'>;
  journal: Journal;
  dir: string;
  stop: AbortSignal;
  timings: Timings;
  log: Log;
  freeRamMb?: () => number;
  frames?: FrameSaver;
}

/** Why the loop ended. */
export type Ended = 'STOPPED' | 'UNPAIRED';

const OUTCOME_COPY: Readonly<Record<Outcome, CopyKey>> = {
  DONE: 'gpuBridge.log.done',
  FAILED: 'gpuBridge.log.clipFailed',
  CANCELLED: 'gpuBridge.log.cancelled',
  DROPPED: 'gpuBridge.log.dropped',
  UNPAIRED: 'gpuBridge.log.clipUnpaired',
};

const freeRam = (): number => toMb(os.freemem());

class Bridge {
  private failures = 0;
  private told = '';
  private readonly frames: FrameSaver;

  constructor(private readonly deps: BridgeDeps) {
    this.frames = deps.frames ?? new FrameSaver();
  }

  private async heartbeat(): Promise<void> {
    await this.deps.client.sync(await this.deps.probe.measure(), true, this.deps.stop);
  }

  private job(call: ToolCall): Promise<Outcome> {
    const { client, probe, identity, journal, dir, stop, timings, log } = this.deps;
    log(t('gpuBridge.log.started', { run: call.request.run_id }));
    return runJob(call, {
      client,
      comfy: () => probe.comfy(),
      clientId: identity.client_id,
      journal,
      frames: this.frames,
      heartbeat: () => this.heartbeat(),
      stop,
      freeRamMb: this.deps.freeRamMb ?? freeRam,
      tempDir: path.join(dir, 'clips'),
      timings,
      log,
    });
  }

  /** A job the bridge cannot read is told so, rather than left to run out its lease. */
  private async unreadable(raw: unknown): Promise<void> {
    const id = text(record(raw).id);
    this.deps.log(t('gpuBridge.log.unknownJob'));
    if (id) await this.deps.client.fail(id, 'REFUSED_WORKFLOW', t('gpuBridge.refused.tool'), this.deps.stop);
  }

  private sayWhyLocked(reasons: readonly string[]): void {
    const said = reasons.join(', ');
    if (said !== this.told) this.deps.log(said ? t('gpuBridge.log.locked', { reasons: said }) : t('gpuBridge.log.ready'));
    this.told = said;
  }

  private async turn(): Promise<Outcome | null> {
    const { client, probe, stop, timings } = this.deps;
    const { job, reasons } = await client.sync(await probe.measure(), false, stop);
    this.failures = 0;
    this.sayWhyLocked(reasons);
    if (job === null) {
      if (reasons.length > 0) await sleep(timings.lockedMs, stop);
      return null;
    }
    const call = readCall(job);
    if (call) return this.job(call);
    await this.unreadable(job);
    return null;
  }

  private async failed(error: unknown): Promise<void> {
    const delay = delayFor(this.failures, this.deps.timings.backoff);
    this.failures += 1;
    this.deps.log(t('gpuBridge.log.unreachable', { reason: messageOf(error), seconds: Math.round(delay / 1000) }));
    await sleep(delay, this.deps.stop);
  }

  async run(): Promise<Ended> {
    // The clip this computer was in the middle of, before asking for another.
    const left = this.deps.journal.entry;
    let resumed: ToolCall | null = left?.held ? left.call : null;
    if (resumed) this.deps.log(t('gpuBridge.log.resumed', { run: resumed.request.run_id }));
    for (;;) {
      if (this.deps.stop.aborted) return 'STOPPED';
      try {
        const outcome = resumed ? await this.job(resumed) : await this.turn();
        resumed = null;
        if (outcome) this.deps.log(t(OUTCOME_COPY[outcome]));
        if (outcome === 'UNPAIRED') return 'UNPAIRED';
      } catch (error) {
        if (error instanceof Unpaired) return 'UNPAIRED';
        if (error instanceof Stopped || this.deps.stop.aborted) return 'STOPPED';
        await this.failed(error).catch(() => undefined);
      }
    }
  }
}

export const runBridge = (deps: BridgeDeps): Promise<Ended> => new Bridge(deps).run();
