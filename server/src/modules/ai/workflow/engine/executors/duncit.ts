import { createHash } from 'node:crypto';
import { actionArgs, actionTool } from '../../graph/actions';
import { asText, renderString, renderValue } from '../../graph/values';
import { hybridSearch } from '@modules/ai/intel/index/intel.search';
import { intelLevel } from '@modules/ai/intel/access/intel.access';
import { INTEL_SOURCES, type IntelSource } from '@modules/ai/intel/intel.constants';
import { intelSettingsService } from '@modules/ai/intel/settings/intelSettings.service';
import { allowedEnvironments, allowedSources } from '@modules/ai/intel/chat/intel.context';
import { assertPublicResolution } from '@modules/ai/intel/connectors/mcp/mcp.ssrf';
import { isNonPublicHost } from '@utils/public-host';
import { outboundFetch } from '@utils/outboundFetch';
import { WorkflowRunModel, WorkflowStepModel } from '../../models/workflowRun.model';
import { WORKFLOW_LIMITS, WorkflowStepError } from '../../workflow.constants';
import { awaitChangeApproval } from '../approvalGate';
import type { StepContext, StepOutcome } from '../context';
import { Suspend } from '../signals';
import { callTool } from '../toolCall';

/** The steps that do something in Duncit, or reach outside it. */

async function runTool({ ctx, node, key }: StepContext, name: string, args: Record<string, unknown>): Promise<StepOutcome> {
  const result = await callTool(ctx, { nodeId: node.id, key, name, args, reason: node.title || node.notes });
  return {
    exit: 'next',
    output: result.output,
    record: { input: { tool: result.tool.name, args: result.args }, tool: result.tool.name, risk: result.tool.risk, reason: node.title, changed: result.changed, simulated: result.simulated, approval_id: result.approvalId },
  };
}

export function tool(step: StepContext): Promise<StepOutcome> {
  return runTool(step, asText(step.config.tool), renderValue(step.config.args ?? {}, step.vars) as Record<string, unknown>);
}

/** This step of this run, as a key the post and boost tools take: 8 to 64 letters, digits, dots and dashes. */
const onceKey = (runId: string, key: string): string => `wf-${runId}-${createHash('sha256').update(key).digest('hex').slice(0, 16)}`;

/** A social step: its form filled in and handed to the Duncit tool behind it. */
export function action(step: StepContext): Promise<StepOutcome> {
  const { ctx, node, key, config, vars } = step;
  const settings = renderValue(config, vars) as Record<string, unknown>;
  // Which tool is the drawing's own word, never something a reference filled in: it is what a person trusted.
  return runTool(step, actionTool(node.kind, config), actionArgs(node.kind, settings, onceKey(ctx.runId, key), String(ctx.workflow._id)));
}

export async function intelSearch({ ctx, config, vars }: StepContext): Promise<StepOutcome> {
  const level = intelLevel(ctx.user.roles);
  if (!level) throw new WorkflowStepError('DENIED', 'The person this workflow runs for has no access to Duncit Intel.');
  const settings = await intelSettingsService.get();
  const policy = intelSettingsService.policyFor(settings, level);
  const named = (Array.isArray(config.sources) ? config.sources.map(asText) : []).filter((source): source is IntelSource => (INTEL_SOURCES as readonly string[]).includes(source));
  const found = await hybridSearch({
    query: renderString(config.query, vars),
    scopes: [...allowedEnvironments('BOTH', policy), 'SHARED'],
    sources: allowedSources(named, policy),
    userId: ctx.user.id,
    level,
    topK: Number(config.top_k) || 6,
    settings,
  });
  if (!found.ok) throw new WorkflowStepError('INTEL', found.message, true);
  return { exit: 'next', output: found.hits.map(({ title, text, url, source, environment, score }) => ({ title, text, url, source, environment, score })) };
}

/** Another workflow, as a run of its own. This one waits for it. */
export async function subflow({ ctx, step, config, vars }: StepContext): Promise<StepOutcome> {
  const { startRun } = await import('../../services/runs.service');
  if (!step.child_run_id) {
    if (ctx.run.depth >= WORKFLOW_LIMITS.maxSubflowDepth) throw new WorkflowStepError('TOO_DEEP', `Workflows can run inside each other ${WORKFLOW_LIMITS.maxSubflowDepth} levels deep.`);
    const child = await startRun({
      workflowId: asText(config.workflow_id),
      actor: ctx.user,
      inputs: renderValue(config.inputs ?? {}, vars) as Record<string, unknown>,
      mode: ctx.run.mode,
      trigger: 'SUBFLOW',
      parentRunId: ctx.runId,
      depth: ctx.run.depth + 1,
    });
    await WorkflowStepModel.updateOne({ _id: step._id }, { $set: { child_run_id: String(child._id) } });
    throw new Suspend('SUBFLOW', null);
  }
  const child = await WorkflowRunModel.findById(step.child_run_id).lean();
  if (!child) throw new WorkflowStepError('SUBFLOW_GONE', 'The run of the other workflow is no longer there.');
  if (child.status === 'SUCCEEDED') return { exit: 'next', output: child.output, record: { child_run_id: step.child_run_id } };
  if (['FAILED', 'STOPPED', 'SKIPPED'].includes(child.status)) throw new WorkflowStepError('SUBFLOW_FAILED', child.error_message || `The other workflow ended as ${child.status.toLowerCase()}.`);
  throw new Suspend('SUBFLOW', null);
}

const HTTP_TIMEOUT_MS = 20_000;
const HTTP_BODY_CAP = 200_000;

function publicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new WorkflowStepError('BAD_URL', 'The address is not a web address.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw new WorkflowStepError('BAD_URL', 'The address must be https, without a name or password in it.');
  if (isNonPublicHost(url.hostname)) throw new WorkflowStepError('BAD_URL', 'Private and internal hosts are not allowed.');
  return url;
}

function parsedBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function httpRequest({ ctx, node, key, config, vars }: StepContext): Promise<StepOutcome> {
  const method = asText(config.method) || 'GET';
  const sends = method !== 'GET';
  let url = renderString(config.url, vars);
  let body = renderString(config.body, vars);
  if (sends && ctx.run.mode === 'TEST') return { exit: 'next', output: { simulated: true, method, url }, record: { simulated: true } };
  let approvalId = '';
  if (sends && !ctx.workflow.trusted_steps.some((trusted) => trusted.node_id === node.id && trusted.tool === 'http_request')) {
    const approved = await awaitChangeApproval(ctx, { key, nodeId: node.id, kind: 'CHANGE', title: `${method} ${url}`, message: node.title, tool: 'http_request', risk: 'WRITE', args: { url, body } });
    const args = approved.args as { url: string; body: string };
    ({ url, body } = args);
    approvalId = String(approved._id);
  }
  const target = publicUrl(url);
  await assertPublicResolution(target);
  const res = await outboundFetch('Workflow web request', target.toString(), {
    method,
    redirect: 'error',
    headers: { accept: 'application/json, text/plain', ...(sends ? { 'content-type': 'application/json' } : {}) },
    body: sends ? body : undefined,
    signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(HTTP_TIMEOUT_MS)]),
  });
  const text = (await res.text()).slice(0, HTTP_BODY_CAP);
  if (!res.ok) throw new WorkflowStepError(`HTTP_${res.status}`, `${target.hostname} answered ${res.status}.`, !sends && res.status >= 500);
  return { exit: 'next', output: { status: res.status, body: parsedBody(text) }, record: { input: { method, url, body }, changed: sends, approval_id: approvalId } };
}
