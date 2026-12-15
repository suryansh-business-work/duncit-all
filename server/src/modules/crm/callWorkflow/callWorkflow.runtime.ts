import { z } from 'zod';
import { issuesText } from '@utils/zod-issues';
import { logs } from '@observability/log';
import type { ChatToolDef, StreamMessage } from '@services/openai/openai.stream';
import type { StreamedToolCall } from '@services/openai/openai.sse';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { callEventService } from '@modules/crm/call/events/callEvent.service';
import type { CallProvider } from '@modules/crm/call/call.provider';
import { CALL_WORKFLOW_DATA_SOURCES, CALL_WORKFLOW_LIMITS } from './callWorkflow.constants';
import { readSource, readSources, type CallLeadContext } from './callWorkflow.data';
import { runCallAction } from './callWorkflow.actions';
import { branchesOf, nodeLine, workflowInstructions, type ResolvedSource } from './callWorkflow.describe';
import { callWorkflowService, sourcesFor, type PublicCallWorkflow } from './callWorkflow.service';

/**
 * Dynamic Content on a live AI call. The model is given the active workflows
 * and four tools; it decides which workflow to enter and which node to move
 * to as the person answers. Each step is checked here (a known workflow, a
 * node of it, an allow-listed source, an action node) and written to the
 * call's timeline as a WORKFLOW event.
 */

const TOOLS: ChatToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'enter_workflow',
      description: 'Start following one of the dynamic workflows, when the conversation matches its "Enter when". Returns its start node and first branches.',
      parameters: { type: 'object', properties: { workflow_id: { type: 'string' } }, required: ['workflow_id'], additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'goto_node',
      description: 'Move to a node of the workflow you are in: the branch matching what the person said, or another node when they change topic.',
      parameters: {
        type: 'object',
        properties: { node_id: { type: 'string' }, reason: { type: 'string', description: 'What the person said that leads here, in a few words.' } },
        required: ['node_id', 'reason'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_data',
      description: 'Read fresh live data about this lead or call.',
      parameters: { type: 'object', properties: { source: { type: 'string', enum: [...CALL_WORKFLOW_DATA_SOURCES] } }, required: ['source'], additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_action',
      description: 'Run the action of the action node you are at (set the lead stage, schedule a callback, add a note). Each action node runs once per call.',
      parameters: {
        type: 'object',
        properties: {
          node_id: { type: 'string' },
          note: { type: 'string', description: 'For a note or a callback: what the person said, briefly.' },
          callback_at: { type: 'string', description: 'For a callback: when the person asked to be called, as an ISO 8601 date and time.' },
        },
        required: ['node_id'],
        additionalProperties: false,
      },
    },
  },
];

const ARGS = {
  enter_workflow: z.object({ workflow_id: z.string().trim().min(1) }),
  goto_node: z.object({ node_id: z.string().trim().min(1), reason: z.string().trim().max(300).default('') }),
  read_data: z.object({ source: z.enum(CALL_WORKFLOW_DATA_SOURCES) }),
  run_action: z.object({
    node_id: z.string().trim().min(1),
    note: z.string().trim().max(CALL_WORKFLOW_LIMITS.text).nullish(),
    callback_at: z.string().trim().max(40).nullish(),
  }),
};

type ToolName = keyof typeof ARGS;
type ToolResult = Record<string, unknown>;

function parseArgs(raw: string): unknown {
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return null;
  }
}

export interface CallWorkflowContext extends CallLeadContext {
  log_id: string;
  provider: CallProvider;
}

export class CallWorkflowSession {
  private current: { workflow: PublicCallWorkflow; nodeId: string } | null = null;
  private readonly done = new Set<string>();

  constructor(
    private readonly ctx: CallWorkflowContext,
    private readonly workflows: PublicCallWorkflow[],
    private readonly data: ResolvedSource[]
  ) {}

  /** The active workflows for this call with the lead's data, or null when there are none. */
  static async load(ctx: CallWorkflowContext): Promise<CallWorkflowSession | null> {
    const workflows = await callWorkflowService.activeForCall();
    if (workflows.length === 0) return null;
    const data = await readSources(sourcesFor(workflows), ctx);
    const session = new CallWorkflowSession(ctx, workflows, data);
    session.event(`${workflows.length} dynamic workflow(s) offered: ${workflows.map((w) => w.name).join(', ')}`, { workflow_ids: workflows.map((w) => w.id) });
    return session;
  }

  instructions(withTools = true): string {
    return workflowInstructions(this.workflows, this.data, withTools);
  }

  tools(): ChatToolDef[] {
    return TOOLS;
  }

  /** Answer every tool call of one model round, in order, as the tool messages to send back. */
  async answer(calls: readonly StreamedToolCall[]): Promise<StreamMessage[]> {
    const out: StreamMessage[] = [];
    for (const call of calls) out.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(await this.handle(call.name, call.arguments)) });
    return out;
  }

  /** One tool call; never throws, a refusal is returned for the model to read. */
  async handle(name: string, raw: string): Promise<ToolResult> {
    if (!Object.hasOwn(ARGS, name)) return this.refuse(`Unknown tool ${name}`);
    const parsed = ARGS[name as ToolName].safeParse(parseArgs(raw));
    if (!parsed.success) return this.refuse(`${name}: ${issuesText(parsed.error)}`);
    const args = parsed.data as Record<string, unknown>;
    try {
      if (name === 'enter_workflow') return this.enter(String(args.workflow_id));
      if (name === 'goto_node') return this.goto(String(args.node_id), String(args.reason));
      if (name === 'read_data') return await this.read(args.source as (typeof CALL_WORKFLOW_DATA_SOURCES)[number]);
      return await this.run(args as z.infer<typeof ARGS.run_action>);
    } catch (error) {
      logs.server.warn('crm', 'call-workflow', { error, log_id: this.ctx.log_id, tool: name });
      return this.refuse(`${name} failed`);
    }
  }

  private enter(workflowId: string): ToolResult {
    const workflow = this.workflows.find((w) => w.id === workflowId);
    if (!workflow) return this.refuse(`No active workflow has the id ${workflowId}`);
    const start = workflow.graph.nodes.find((node) => node.type === 'start');
    const nodeId = start?.id ?? '';
    this.current = { workflow, nodeId };
    this.event(`Entered workflow "${workflow.name}"`, { workflow_id: workflow.id, node_id: nodeId });
    return { ok: true, workflow_id: workflow.id, node_id: nodeId, next: branchesOf(workflow.graph, nodeId) };
  }

  private goto(nodeId: string, reason: string): ToolResult {
    if (!this.current) return this.refuse('Call enter_workflow first');
    const { workflow, nodeId: from } = this.current;
    const node = workflow.graph.nodes.find((n) => n.id === nodeId);
    if (!node) return this.refuse(`Workflow "${workflow.name}" has no node ${nodeId}`);
    const viaBranch = branchesOf(workflow.graph, from).some((b) => b.node_id === nodeId);
    this.current = { workflow, nodeId };
    this.event(`Moved to ${node.id} (${node.type})${reason ? `: ${reason}` : ''}`, { workflow_id: workflow.id, from, node_id: node.id, via_branch: viaBranch, reason });
    return { ok: true, node_id: node.id, type: node.type, step: nodeLine(node), next: branchesOf(workflow.graph, node.id) };
  }

  private async read(source: (typeof CALL_WORKFLOW_DATA_SOURCES)[number]): Promise<ToolResult> {
    const value = await readSource(source, this.ctx);
    this.event(`Read ${source}`, { source });
    return { ok: true, source, value };
  }

  private async run(args: z.infer<typeof ARGS.run_action>): Promise<ToolResult> {
    const node = this.current?.workflow.graph.nodes.find((n) => n.id === args.node_id);
    if (!this.current || node?.type !== 'action') return this.refuse(`${args.node_id} is not an action node of the workflow you are in`);
    const key = `${this.current.workflow.id}:${node.id}`;
    if (this.done.has(key)) return { ok: true, detail: 'Already done on this call' };
    const result = await runCallAction(node.data, args, this.ctx);
    if (result.ok) this.done.add(key);
    const message = result.ok ? `Ran ${node.data.action}: ${result.detail}` : `Could not run ${node.data.action}: ${result.error}`;
    this.event(message, { workflow_id: this.current.workflow.id, node_id: node.id, action: node.data.action, ok: result.ok }, result.ok ? 'INFO' : 'WARN');
    return { ...result };
  }

  private refuse(error: string): ToolResult {
    this.event(error, {}, 'WARN');
    return { ok: false, error };
  }

  private event(message: string, data: Record<string, unknown>, level: 'INFO' | 'WARN' = 'INFO'): void {
    callEventService.record({ log_id: this.ctx.log_id, provider: this.ctx.provider, mode: 'AI', kind: 'WORKFLOW', level, message, data });
  }
}

/**
 * The workflow block of a turn-by-turn (Twilio) AI call's instructions, which
 * has no tools: '' when the call has no lead or there is no active workflow.
 */
export async function workflowContextForLog(logId: string, provider: CallProvider): Promise<string> {
  try {
    const log = await communicationLogService.get(logId);
    if (!log) return '';
    const session = await CallWorkflowSession.load({ log_id: logId, provider, entity_type: log.entity_type, lead_id: log.entity_id, agent_id: log.created_by ?? '' });
    return session ? session.instructions(false) : '';
  } catch (error) {
    // The call goes on with its Static Content alone.
    logs.server.warn('crm', 'call-workflow', { error, log_id: logId, msg: 'Dynamic workflows could not load' });
    return '';
  }
}
