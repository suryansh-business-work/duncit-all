import type { RunStep } from '../../lib/types';

/** Playing a run again: what its steps looked like at each moment something started or ended. */

export interface Moment {
  at: number;
  stepId: string;
  ended: boolean;
}

export function momentsOf(steps: readonly RunStep[]): Moment[] {
  const moments = steps.flatMap((step) => {
    const started: Moment = { at: Date.parse(step.started_at), stepId: step.id, ended: false };
    return step.finished_at ? [started, { at: Date.parse(step.finished_at), stepId: step.id, ended: true }] : [started];
  });
  // At the same moment one step ends before the next one starts; a step never ends before its own start.
  return moments.sort((a, b) => a.at - b.at || (a.stepId === b.stepId ? Number(a.ended) - Number(b.ended) : Number(b.ended) - Number(a.ended)));
}

/** The steps as they were after the first `position` moments. */
export function stepsAt(steps: readonly RunStep[], moments: readonly Moment[], position: number): RunStep[] {
  const passed = moments.slice(0, position);
  const started = new Set(passed.map((moment) => moment.stepId));
  const ended = new Set(passed.filter((moment) => moment.ended).map((moment) => moment.stepId));
  return steps
    .filter((step) => started.has(step.id))
    .map((step) => (ended.has(step.id) || !step.finished_at ? step : { ...step, status: 'RUNNING', exit: '', error_message: '', duration_ms: 0 }));
}
