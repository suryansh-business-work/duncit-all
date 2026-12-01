import { rankTools } from '@modules/ai/askDuncit/mcp/askDuncit.search';
import { modelParameters } from '@modules/ai/askDuncit/mcp/askDuncit.engine';
import { compactParameters } from '@modules/ai/askDuncit/mcp/askDuncit.toolSheet';
import { categoriesOf } from '@microservices/mcp/catalog/self-service';
import { summaryOf } from '@microservices/mcp/tools/meta/shared';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChatStream, type ChatToolDef, type StreamMessage } from '@services/openai/openai.stream';
import type { StreamedToolCall } from '@services/openai/openai.sse';
import { asText, isEmpty, renderString } from '../../graph/values';
import { WorkflowStepModel, type IWorkflowStep } from '../../models/workflowRun.model';
import { logDecision } from '../../services/decisions.service';
import { lessonsFor } from '../../services/lessons.service';
import { WORKFLOW_LIMITS, WorkflowStepError } from '../../workflow.constants';
import { aiFailure, parseJson } from '../ai';
import type { StepContext, StepOutcome } from '../context';
import { Halt, Suspend } from '../signals';
import { callTool } from '../toolCall';
import { toolBoxFor } from '../tools';
import { fenced } from './think';

/**
 * An agent: reaches a goal with Duncit's tools, deciding each step by itself.
 * Every action is a step of its own in the history and a row in the decision
 * log with its reason. Its conversation is kept, so it can wait for an approval
 * for days and carry on.
 */

interface AgentState {
  messages: StreamMessage[];
  pending: StreamedToolCall[];
  round: number;
  actions: number;
  tokens: number;
  changed: boolean;
  [key: string]: unknown;
}

const MAX_RESULT_CHARS = 16_000;

const str = (description: string) => ({ type: 'string', description });
const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[]): ChatToolDef => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

const AGENT_TOOLS: ChatToolDef[] = [
  fn('find_tools', 'Find Duncit tools by what you want to do.', { query: str('A few words.') }, ['query']),
  fn('describe_tool', 'Everything about one tool before you call it.', { name: str('The tool name.') }, ['name']),
  fn('call_tool', 'Run a Duncit tool.', { name: str('The tool name.'), arguments: { type: 'object', description: 'Its arguments.' }, why: str('Why this, and why now. Kept in the decision log.') }, ['name', 'arguments', 'why']),
  fn('finish', 'The goal is reached, or cannot be.', { result: { description: 'The answer, in the shape asked for.' }, reached: { type: 'boolean' }, summary: str('What was done, in a line or two.') }, ['result', 'reached', 'summary']),
];

const json = (value: unknown) => JSON.stringify(value);

async function allowedTools({ ctx, config }: StepContext): Promise<McpTool[]> {
  const box = await toolBoxFor(ctx.user);
  const names = Array.isArray(config.tools) ? config.tools.map(asText).filter(Boolean) : [];
  const categories = Array.isArray(config.categories) ? config.categories.map(asText).filter(Boolean) : [];
  return box.usable.filter(
    (tool) =>
      (config.allow_changes === true || tool.risk === 'READ') &&
      (!names.length || names.includes(tool.name)) &&
      (!categories.length || categoriesOf(tool).some((category) => categories.includes(category)))
  );
}

async function firstState(step: StepContext): Promise<AgentState> {
  const { ctx, node, config, vars } = step;
  const lessons = await lessonsFor(String(ctx.workflow._id), node.id);
  const system = await resolvePrompt('workflow.agent', {
    workflow: ctx.workflow.name,
    changes: config.allow_changes === true ? 'You may change data. Some changes wait for a person; you get their answer.' : 'You may only read. Nothing you do changes data.',
    lessons: lessons.length ? lessons.map((lesson) => `- ${lesson.text}`).join('\n') : 'None yet.',
    shape: asText(config.shape) || 'A short text.',
    now: asText(vars.now),
  });
  const user = `Goal: ${renderString(config.goal, vars)}\n\nWhat is known:\n${fenced('earlier steps', renderString(config.context, vars))}`;
  return { messages: [{ role: 'system', content: system.content }, { role: 'user', content: user }], pending: [], round: 0, actions: 0, tokens: 0, changed: false };
}

const saveState = (step: IWorkflowStep, state: AgentState) => WorkflowStepModel.updateOne({ _id: step._id }, { $set: { state } });

function argsOf(call: StreamedToolCall): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(call.arguments || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const sheet = (tool: McpTool, withParameters: boolean) => ({
  name: tool.name,
  title: tool.title,
  changes_data: tool.risk !== 'READ',
  summary: summaryOf(tool.description),
  ...(withParameters ? { parameters: compactParameters(tool) } : {}),
});

/** One action, as a step of its own under the agent's. */
async function openAction(step: StepContext, key: string, name: string, args: unknown, why: string): Promise<IWorkflowStep> {
  const existing = await WorkflowStepModel.findOne({ run_id: step.ctx.run._id, key });
  if (existing) return existing;
  return WorkflowStepModel.create({
    run_id: step.ctx.run._id,
    workflow_id: step.ctx.workflow._id,
    key,
    node_id: step.node.id,
    kind: 'agent_action',
    title: name,
    parent_key: step.key,
    input: args,
    tool: name,
    reason: why,
    started_at: new Date(),
  });
}

async function closeAction(action: IWorkflowStep, patch: Partial<IWorkflowStep>): Promise<void> {
  const finished = new Date();
  await WorkflowStepModel.updateOne({ _id: action._id }, { $set: { ...patch, in_flight: false, finished_at: finished, duration_ms: finished.getTime() - action.started_at.getTime() } });
}

async function act(step: StepContext, state: AgentState, args: Record<string, unknown>, allowed: ReadonlyMap<string, McpTool>): Promise<string> {
  const { ctx, node, config } = step;
  const name = asText(args.name);
  const why = asText(args.why).slice(0, 1000);
  if (!allowed.has(name)) return json({ error: 'This tool is not available to you. Find another, or finish.' });
  const key = `${step.key}#${state.actions}`;
  const action = await openAction(step, key, name, args.arguments, why);
  if (action.in_flight) {
    await closeAction(action, { status: 'INTERRUPTED', error_code: 'INTERRUPTED', error_message: 'The server restarted while this was going on.' });
    state.actions += 1;
    return json({ error: 'The server restarted during this call, so it may or may not have happened. Read the data to find out before trying again.' });
  }
  try {
    const result = await callTool(ctx, { nodeId: node.id, key, name, args: (args.arguments ?? {}) as Record<string, unknown>, reason: why });
    const decision = await logDecision({ ctx, nodeId: node.id, key, kind: 'AGENT_ACTION', question: renderString(config.goal, step.vars), options: [], choice: name, label: result.tool.title, reasoning: why, confidence: null, madeBy: 'AI', model: asText(config.model) });
    await closeAction(action, { status: 'SUCCEEDED', output: result.output, risk: result.tool.risk, changed: result.changed, simulated: result.simulated, approval_id: result.approvalId, decision_id: decision });
    state.changed = state.changed || result.changed;
    state.actions += 1;
    const text = json({ status: 'ok', data: result.output });
    return fenced(`tool:${name}`, text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}… (cut: ask for a narrower page)` : text);
  } catch (error) {
    if (error instanceof Suspend || error instanceof Halt) throw error;
    const failure = error instanceof WorkflowStepError ? error : new WorkflowStepError('INTERNAL', 'The tool failed.');
    await closeAction(action, { status: 'FAILED', error_code: failure.code, error_message: failure.message });
    state.actions += 1;
    return json({ error: failure.message, code: failure.code });
  }
}

type Finished = { result: unknown; reached: boolean; summary: string };

async function dispatch(step: StepContext, state: AgentState, call: StreamedToolCall, allowed: ReadonlyMap<string, McpTool>): Promise<{ content: string; finished?: Finished }> {
  const args = argsOf(call);
  if (call.name === 'find_tools') {
    const found = rankTools([...allowed.values()], asText(args.query), 10);
    return { content: json(found.map(({ tool }, index) => sheet(tool, index < 4))) };
  }
  if (call.name === 'describe_tool') {
    const tool = allowed.get(asText(args.name));
    return { content: json(tool ? { ...sheet(tool, false), parameters: modelParameters(tool) } : { error: 'This tool is not available to you.' }) };
  }
  if (call.name === 'finish') return { content: json({ status: 'finished' }), finished: { result: args.result ?? null, reached: args.reached !== false, summary: asText(args.summary) } };
  if (call.name === 'call_tool') return { content: await act(step, state, args, allowed) };
  return { content: json({ error: 'There is no such function.' }) };
}

/** Asks the model what to do next. Its answer is kept before anything is done about it. */
async function think(step: StepContext, state: AgentState): Promise<string | null> {
  const { ctx, config } = step;
  const res = await openaiChatStream({
    task: 'workflow.agent',
    messages: state.messages,
    tools: AGENT_TOOLS,
    model: asText(config.model) || ctx.settings.default_model || undefined,
    max_tokens: 3000,
    detail: `workflow ${String(ctx.workflow._id)}`,
    user_id: ctx.user.id,
    signal: ctx.signal,
  });
  if (!res.ok) {
    if (res.code === 'ABORTED') throw new Halt('CANCEL');
    throw aiFailure(res.code, res.message);
  }
  state.tokens += res.usage.total_tokens;
  state.round += 1;
  state.pending = res.toolCalls;
  state.messages.push({
    role: 'assistant',
    content: res.content || null,
    ...(res.toolCalls.length ? { tool_calls: res.toolCalls.map((call) => ({ id: call.id, type: 'function' as const, function: { name: call.name, arguments: call.arguments } })) } : {}),
  });
  await saveState(step.step, state);
  return res.toolCalls.length ? null : res.content;
}

/** Does what the model asked for, one call at a time. A wait leaves the rest for later. */
async function work(step: StepContext, state: AgentState, allowed: ReadonlyMap<string, McpTool>): Promise<Finished | null> {
  const [call] = state.pending;
  if (!call) return null;
  const done = await dispatch(step, state, call, allowed);
  state.messages.push({ role: 'tool', tool_call_id: call.id, content: done.content });
  state.pending = state.pending.slice(1);
  await saveState(step.step, state);
  if (done.finished) return done.finished;
  return work(step, state, allowed);
}

function shaped(text: string, config: Record<string, unknown>): unknown {
  if (isEmpty(config.shape)) return text.trim();
  try {
    return parseJson(text);
  } catch {
    return text.trim();
  }
}

export async function agent(step: StepContext): Promise<StepOutcome> {
  const { ctx, config } = step;
  if (!ctx.settings.allow_agents) throw new WorkflowStepError('AGENTS_OFF', 'AI agents are switched off in the workflow settings.');
  const allowed = new Map((await allowedTools(step)).map((tool) => [tool.name, tool]));
  const state = isEmpty(step.step.state) ? await firstState(step) : (step.step.state as AgentState);
  const limit = Math.min(Number(config.max_steps) || 10, WORKFLOW_LIMITS.maxAgentSteps);

  const turn = async (): Promise<StepOutcome> => {
    const finished = await work(step, state, allowed);
    const record = { tokens: state.tokens, changed: state.changed };
    if (finished) {
      if (!finished.reached) throw new WorkflowStepError('GOAL_NOT_REACHED', finished.summary || 'The agent could not reach the goal.');
      return { exit: 'next', output: finished.result, record: { ...record, reason: finished.summary } };
    }
    if (state.round >= limit) throw new WorkflowStepError('TOO_MANY_STEPS', `The agent did not finish within ${limit} rounds.`);
    const text = await think(step, state);
    if (text !== null) return { exit: 'next', output: shaped(text, config), record };
    return turn();
  };
  return turn();
}
