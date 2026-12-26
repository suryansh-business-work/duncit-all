import type { AuthUser } from '@context';
import type { CallSession } from '@microservices/mcp/execute/pipeline';
import { appFormat } from '@utils/app-time';
import type { WorkflowNode } from '../graph/graph.types';
import type { Vars } from '../graph/values';
import type { IWorkflow } from '../models/workflow.model';
import type { IWorkflowRun, IWorkflowStep } from '../models/workflowRun.model';
import type { WorkflowSettings } from '../services/settings.service';

/** Everything the steps of one run share. */
export interface RunContext {
  run: IWorkflowRun;
  runId: string;
  workflow: Pick<IWorkflow, '_id' | 'name' | 'owner_id' | 'approval_mode' | 'trusted_steps'>;
  user: AuthUser;
  session: CallSession;
  settings: WorkflowSettings;
  signal: AbortSignal;
  /** {{vars.*}}, shared by every level of the run. */
  values: Record<string, unknown>;
  /** {{steps.*}}: each step's latest result. */
  results: Record<string, unknown>;
  /** What was already done, by key: how a run carries on where it was. */
  done: Map<string, IWorkflowStep>;
  /** The last thing a step answered, for a run without a Finish step. */
  last: { output: unknown };
  ended: { output: unknown; message: string; failed: boolean } | null;
}

/** One step about to run, in its place. */
export interface StepContext {
  ctx: RunContext;
  node: WorkflowNode;
  key: string;
  step: IWorkflowStep;
  vars: Vars;
  config: Record<string, unknown>;
}

/** What a step answered and the exit it leaves by. */
export interface StepOutcome {
  exit: string;
  output: unknown;
  /** Kept on the step's record. */
  record?: Partial<Pick<IWorkflowStep, 'input' | 'tokens' | 'tool' | 'risk' | 'reason' | 'changed' | 'simulated' | 'decision_id' | 'child_run_id' | 'approval_id'>>;
}

/** What {{references}} read at one step. */
export function varsFor(ctx: RunContext, extra: Vars = {}): Vars {
  const now = new Date();
  return {
    input: ctx.run.inputs ?? {},
    event: ctx.run.event ?? {},
    steps: ctx.results,
    vars: ctx.values,
    run: { id: ctx.runId, workflow: ctx.workflow.name, workflow_id: String(ctx.workflow._id), mode: ctx.run.mode },
    now: appFormat(now, "yyyy-MM-dd'T'HH:mm:ssxxx"),
    today: appFormat(now, 'yyyy-MM-dd'),
    ...extra,
  };
}
