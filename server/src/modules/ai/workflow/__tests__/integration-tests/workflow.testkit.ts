import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import type { AuthUser } from '@context';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import type { WorkflowEdge, WorkflowNode } from '../../graph/graph.types';
import { defaultConfig, nodeKind } from '../../graph/nodeKinds';
import { executeRun } from '../../engine/runner';
import type { IWorkflow } from '../../models/workflow.model';
import { WorkflowRunModel, WorkflowStepModel, type IWorkflowRun } from '../../models/workflowRun.model';
import { createWorkflow } from '../../services/definitions.service';
import { startRun, type StartInput } from '../../services/runs.service';

/** What the engine's integration suites share: small tools, small drawings and a run taken step by step. */

type ToolPatch = Partial<Pick<McpTool, 'risk' | 'confirm' | 'outward' | 'category'>> & { field?: string; required?: string[] };

export function tool(name: string, patch: ToolPatch = {}): McpTool {
  const { field = name, required = [], ...rest } = patch;
  return {
    name,
    title: `Tool ${name}`,
    description: `Does ${name}.`,
    category: 'crm',
    kind: rest.risk && rest.risk !== 'READ' ? 'MUTATION' : 'QUERY',
    risk: 'READ',
    confirm: false,
    outward: false,
    inputSchema: { type: 'object', properties: Object.fromEntries([...required, 'query', 'id', 'text'].map((key) => [key, { type: 'string' }])), required },
    source: 'graphql',
    field,
    module: 'crmTypeDefs',
    operationName: name,
    argNames: ['id', 'text', 'query'],
    ...rest,
  } as unknown as McpTool;
}

export const FAKE_TOOLS: readonly McpTool[] = [
  tool('read_rows'),
  tool('read_more'),
  tool('create_note', { risk: 'WRITE', field: 'createNote' }),
  tool('delete_note', { risk: 'DESTRUCTIVE', confirm: true, field: 'deleteNote', required: ['id'] }),
  tool('send_message', { risk: 'WRITE', outward: true, field: 'sendMessage' }),
  tool('pay_host', { risk: 'WRITE', category: 'finance', field: 'payHost' }),
  tool('workflows_run_workflow', { risk: 'WRITE', category: 'workflows' as never, field: 'runWorkflow' }),
];

export const fakeCatalog = () => ({ tools: FAKE_TOOLS, byName: new Map(FAKE_TOOLS.map((one) => [one.name, one])), skipped: [] });

export async function manager(roles: string[] = ['WORKFLOWS_MANAGER']): Promise<AuthUser> {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, auth: { email: `${String(_id)}@duncit.test` }, profile: { first_name: 'Asha', last_name: 'Rao', username: String(_id) }, metadata: { role_keys: roles, status: 'ACTIVE' } } as never);
  return { id: String(_id), email: `${String(_id)}@duncit.test`, roles };
}

export const step = (id: string, kind: string, config: Record<string, unknown> = {}): WorkflowNode => {
  const meta = nodeKind(kind);
  return { id, kind, title: id, notes: '', config: { ...(meta ? defaultConfig(meta) : {}), ...config }, x: 1, y: 1 };
};

/** `a>b` by next, `a:yes>b` by an exit. */
export function arrows(...lines: string[]): WorkflowEdge[] {
  return lines.map((line) => {
    const [from, target] = line.split('>');
    const [source, source_handle = 'next'] = from.split(':');
    return { id: line, source, source_handle, target };
  });
}

export async function workflowOf(actor: AuthUser, nodes: WorkflowNode[], edges: WorkflowEdge[], patch: Partial<IWorkflow> = {}): Promise<IWorkflow> {
  const workflow = await createWorkflow({ name: 'Test workflow' }, actor, { source: 'PORTAL', drawing: { nodes: [step('start', 'start'), ...nodes], edges, inputs: [] }, overMcp: false });
  workflow.set({ status: 'ACTIVE', ...patch });
  return workflow.save();
}

export async function go(workflow: IWorkflow, actor: AuthUser, patch: Partial<StartInput> = {}): Promise<IWorkflowRun> {
  const run = await startRun({ workflowId: String(workflow._id), actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL', ...patch });
  return work(String(run._id));
}

/** Lets a queued run work until it stops. */
export async function work(runId: string): Promise<IWorkflowRun> {
  await executeRun(runId);
  return WorkflowRunModel.findById(runId).orFail();
}

export async function stepsOf(run: IWorkflowRun): Promise<Record<string, string>> {
  const steps = await WorkflowStepModel.find({ run_id: run._id });
  return Object.fromEntries(steps.map((one) => [one.key, one.status]));
}

export const stepAt = (run: IWorkflowRun, key: string) => WorkflowStepModel.findOne({ run_id: run._id, key }).orFail();
