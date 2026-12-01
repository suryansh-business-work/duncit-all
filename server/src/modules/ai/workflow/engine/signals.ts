import { hostname } from 'node:os';
import { HEARTBEAT_MS, LEASE_MS, type RunControl } from '../workflow.constants';
import { WorkflowRunModel } from '../models/workflowRun.model';
import { getWorkflowSettings } from '../services/settings.service';

/**
 * How a run ends early or waits, and how a person reaches into one that is
 * running, whichever process it runs in.
 */

/** The run waits for a person or a moment. It carries on where it was. */
export class Suspend extends Error {
  constructor(
    readonly kind: 'APPROVAL' | 'DELAY' | 'SUBFLOW',
    readonly resumeAt: Date | null
  ) {
    super(`Waiting: ${kind}`);
  }
}

/** A person paused or stopped the run, or everything. */
export class Halt extends Error {
  constructor(
    readonly control: Exclude<RunControl, 'NONE'>,
    /** Everything is paused, not this run. */
    readonly bySettings = false
  ) {
    super(`Halted: ${control}`);
  }
}

export const WORKER_ID = `${hostname()}:${process.pid}`;

const controllers = new Map<string, AbortController>();

/** Cancels a run's work in this process at once; another process reads `control` at its next heartbeat. */
export function abortLocally(runId: string): void {
  controllers.get(runId)?.abort();
}

export interface RunSignal {
  signal: AbortSignal;
  stop(): void;
}

/** Keeps the run's lease while it works, and watches for a cancel. */
export function watchRun(runId: string): RunSignal {
  const controller = new AbortController();
  controllers.set(runId, controller);
  const beat = async () => {
    const run = await WorkflowRunModel.findOneAndUpdate(
      { _id: runId, worker_id: WORKER_ID },
      { $set: { lease_until: new Date(Date.now() + LEASE_MS) } },
      { new: true }
    )
      .select('control')
      .lean();
    // Nobody holds the run for this process any more, or it was cancelled.
    if (!run || run.control === 'CANCEL') controller.abort();
  };
  const timer = setInterval(() => {
    beat().catch(() => undefined);
  }, HEARTBEAT_MS);
  timer.unref?.();
  return {
    signal: controller.signal,
    stop() {
      clearInterval(timer);
      controllers.delete(runId);
    },
  };
}

/** Throws when the run should not take another step. */
export async function checkControl(runId: string, signal: AbortSignal): Promise<void> {
  if (signal.aborted) throw new Halt('CANCEL');
  const [run, settings] = await Promise.all([WorkflowRunModel.findById(runId).select('control').lean(), getWorkflowSettings()]);
  if (!run) throw new Halt('CANCEL');
  if (run.control !== 'NONE') throw new Halt(run.control);
  if (settings.paused) throw new Halt('PAUSE', true);
}
