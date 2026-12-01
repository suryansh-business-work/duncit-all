import type { Run, RunStep } from '../../lib/types';

/** A run's figures while it works: the server adds them up when it rests, the steps say them now. */

const DONE: ReadonlySet<string> = new Set(['SUCCEEDED', 'FAILED', 'SKIPPED', 'INTERRUPTED']);

const sum = (steps: readonly RunStep[], of: (step: RunStep) => number): number => steps.reduce((total, step) => total + of(step), 0);

export function figuresOf(run: Run) {
  const { steps } = run;
  return {
    done: new Set(steps.filter((step) => !step.parent_key && DONE.has(step.status)).map((step) => step.node_id)).size,
    total: run.nodes.filter((node) => node.kind !== 'note').length,
    changes: Math.max(run.changes, sum(steps, (step) => (step.changed && step.kind !== 'ai_agent' ? 1 : 0))),
    calls: Math.max(run.tool_calls, sum(steps, (step) => (step.tool && step.status === 'SUCCEEDED' ? 1 : 0))),
    tokens: Math.max(run.tokens_used, sum(steps, (step) => step.tokens_used)),
  };
}
