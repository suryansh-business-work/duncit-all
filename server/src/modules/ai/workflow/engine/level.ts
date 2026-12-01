import type { WorkflowGraph, WorkflowNode } from '../graph/graph.types';
import { EACH, MAIN_SCOPE, levelOf, type Topology } from '../graph/topology';
import { isEmpty, renderValue, type Vars } from '../graph/values';
import { WorkflowStepModel } from '../models/workflowRun.model';
import { WORKFLOW_LIMITS, WorkflowStepError } from '../workflow.constants';
import { varsFor, type RunContext } from './context';
import { Suspend, checkControl } from './signals';
import { assertSize, recall, runStep } from './steps';

/**
 * Runs one level of a workflow: the steps outside loops, or a loop's body for
 * one item. A step starts once every arrow into it is settled and at least one
 * was taken; steps that do not depend on each other run side by side. A step
 * that waits holds back only what comes after it.
 */

interface Level {
  ctx: RunContext;
  graph: WorkflowGraph;
  topology: Topology;
  /** Where this level sits: '' or `loop[2]/`. */
  path: string;
  extra: Vars;
}

interface Progress {
  settled: Map<string, boolean>;
  finished: Set<string>;
  running: Map<string, Promise<Ended>>;
  waiting: Suspend[];
  failure: unknown;
}

interface Ended {
  node: WorkflowNode;
  exit: string | null;
  error: unknown;
}

/** Marks every arrow out of a step as taken or not. `null`: the step did not run. */
function settle(level: Level, progress: Progress, node: WorkflowNode, exit: string | null): void {
  progress.finished.add(node.id);
  for (const edge of level.graph.edges) if (edge.source === node.id) progress.settled.set(edge.id, exit !== null && edge.source_handle === exit);
}

function readiness(level: Level, progress: Progress, node: WorkflowNode, entries: ReadonlySet<string>): 'RUN' | 'SKIP' | 'WAIT' {
  if (entries.has(node.id)) return 'RUN';
  const incoming = level.graph.edges.filter((edge) => edge.target === node.id);
  const taken = incoming.some((edge) => progress.settled.get(edge.id) === true);
  if (node.kind === 'merge' && node.config.wait === 'any' && taken) return 'RUN';
  if (incoming.some((edge) => !progress.settled.has(edge.id))) return 'WAIT';
  return taken ? 'RUN' : 'SKIP';
}

function launch(level: Level, progress: Progress, node: WorkflowNode): void {
  const key = `${level.path}${node.id}`;
  const work = node.kind === 'loop' ? runLoop(level, node, key) : runStep(level.ctx, node, key, level.extra);
  progress.running.set(
    node.id,
    work.then(
      (exit) => ({ node, exit, error: null }),
      (error: unknown) => ({ node, exit: null, error })
    )
  );
}

/** Starts what can start and passes over what will not run, until neither is left. */
function advance(level: Level, progress: Progress, entries: ReadonlySet<string>): void {
  let moved = true;
  while (moved) {
    moved = false;
    for (const node of level.graph.nodes) {
      if (node.kind === 'note' || progress.finished.has(node.id) || progress.running.has(node.id)) continue;
      const ready = readiness(level, progress, node, entries);
      if (ready === 'SKIP') {
        settle(level, progress, node, null);
        moved = true;
      } else if (ready === 'RUN' && progress.failure === null && progress.running.size < WORKFLOW_LIMITS.maxParallel) {
        launch(level, progress, node);
      }
    }
  }
}

/** One step ended: its arrows are settled, or the level is waiting or failing. */
function land(level: Level, progress: Progress, ended: Ended): void {
  progress.running.delete(ended.node.id);
  if (ended.error === null) {
    settle(level, progress, ended.node, ended.exit);
    return;
  }
  // Not settled: what comes after a waiting or failed step stays where it is.
  progress.finished.add(ended.node.id);
  if (ended.error instanceof Suspend) progress.waiting.push(ended.error);
  else progress.failure ??= ended.error;
}

const earliest = (waits: readonly Suspend[]): Suspend => {
  const moments = waits.flatMap((wait) => (wait.resumeAt ? [wait.resumeAt.getTime()] : []));
  const kind = waits.find((wait) => wait.kind === 'APPROVAL')?.kind ?? waits[0].kind;
  return new Suspend(kind, moments.length ? new Date(Math.min(...moments)) : null);
};

export async function runLevel(level: Level, entryIds: readonly string[]): Promise<void> {
  const entries = new Set(entryIds);
  const progress: Progress = { settled: new Map(), finished: new Set(), running: new Map(), waiting: [], failure: null };
  const turn = async (): Promise<void> => {
    advance(level, progress, entries);
    if (progress.running.size === 0) return;
    land(level, progress, await Promise.race(progress.running.values()));
    await turn();
  };
  await turn();
  if (progress.failure !== null) throw progress.failure;
  if (progress.waiting.length) throw earliest(progress.waiting);
}

const itemsOf = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  // A page of a table: the list is under one of its usual names.
  if (value && typeof value === 'object') {
    const inner = Object.values(value).find((one) => Array.isArray(one));
    if (inner) return inner as unknown[];
  }
  return isEmpty(value) ? [] : [value];
};

/** The items are kept with the loop's record, so carrying on goes through the same ones. */
async function loopItems(level: Level, node: WorkflowNode, key: string): Promise<{ items: unknown[]; id: unknown }> {
  const { ctx } = level;
  const before = ctx.done.get(key);
  if (before) return { items: (before.state as { items: unknown[] }).items, id: before._id };
  const found = itemsOf(renderValue(node.config.items, varsFor(ctx, level.extra)));
  const items = found.slice(0, Math.min(Number(node.config.max_items) || 25, WORKFLOW_LIMITS.maxLoopItems));
  assertSize(items);
  const created = await WorkflowStepModel.create({
    run_id: ctx.run._id,
    workflow_id: ctx.workflow._id,
    key,
    node_id: node.id,
    kind: node.kind,
    title: node.title,
    input: { items: found.length, used: items.length },
    state: { items },
    started_at: new Date(),
  });
  ctx.done.set(key, created);
  return { items, id: created._id };
}

async function runItem(level: Level, node: WorkflowNode, key: string, item: unknown, index: number): Promise<unknown> {
  const { ctx, topology } = level;
  const graph = levelOf({ nodes: [...topology.byId.values()], edges: [...topology.outgoing.values()].flat() }, topology, node.id);
  const entries = (topology.outgoing.get(node.id) ?? []).filter((edge) => edge.source_handle === EACH).map((edge) => edge.target);
  const extra = { ...level.extra, item, index };
  // The item before must not answer for this one.
  for (const one of graph.nodes) delete ctx.results[one.id];
  ctx.last.output = null;
  await runLevel({ ...level, graph, path: `${key}[${index}]/`, extra }, entries);
  return isEmpty(node.config.collect) ? ctx.last.output : renderValue(node.config.collect, varsFor(ctx, extra));
}

async function runLoop(level: Level, node: WorkflowNode, key: string): Promise<string> {
  const { ctx } = level;
  const finished = ctx.done.get(key);
  if (finished?.status === 'SUCCEEDED') {
    recall(ctx, node, finished);
    return 'done';
  }
  await checkControl(ctx.runId, ctx.signal);
  const { items, id } = await loopItems(level, node, key);
  const results: unknown[] = [];
  const failures: { index: number; message: string }[] = [];
  const next = async (index: number): Promise<void> => {
    if (index >= items.length) return;
    try {
      results.push(await runItem(level, node, key, items[index], index));
    } catch (error) {
      if (!(error instanceof WorkflowStepError) || node.config.stop_on_error !== false) throw error;
      failures.push({ index, message: error.message });
    }
    await next(index + 1);
  };
  await next(0);
  const output = { items: results, count: results.length, failed: failures };
  assertSize(output);
  const record = ctx.done.get(key);
  const ended = new Date();
  const patch = { status: 'SUCCEEDED' as const, exit: 'done', output, no_output: results.length === 0, finished_at: ended, duration_ms: ended.getTime() - (record?.started_at.getTime() ?? ended.getTime()) };
  await WorkflowStepModel.updateOne({ _id: id }, { $set: patch });
  if (record) {
    Object.assign(record, patch);
    recall(ctx, node, record);
  }
  return 'done';
}

/** The whole workflow, from Start. */
export function runMain(ctx: RunContext, graph: WorkflowGraph, topology: Topology): Promise<void> {
  const starts = graph.nodes.filter((node) => node.kind === 'start').map((node) => node.id);
  return runLevel({ ctx, graph: levelOf(graph, topology, MAIN_SCOPE), topology, path: '', extra: {} }, starts);
}
