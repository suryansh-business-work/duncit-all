import { appFormat, getAppTimeZone } from '@utils/app-time';
import type { CallWorkflowDataSource } from './callWorkflow.constants';
import type { CallWorkflowGraph, CallWorkflowNode } from './callWorkflow.graph';
import type { SourceValue } from './callWorkflow.data';

/**
 * The words the AI reads about the Dynamic Content workflows: when to enter
 * each, a compact line per node with its branches, and the lead's live data.
 * Kept short on purpose — every token here is read before every reply.
 */

export interface DescribedWorkflow {
  id: string;
  name: string;
  entry_conditions: string;
  graph: CallWorkflowGraph;
}

export interface ResolvedSource {
  source: CallWorkflowDataSource;
  value: SourceValue;
}

const quote = (value: string | undefined) => `"${(value ?? '').replaceAll('"', "'")}"`;

/** What one node asks of the AI, in a few words. */
export function nodeLine(node: CallWorkflowNode): string {
  const data = node.data;
  switch (node.type) {
    case 'say':
      return `say ${quote(data.text)}`;
    case 'ask':
      return `ask ${quote(data.text)}`;
    case 'data':
      return `read ${data.source}`;
    case 'condition':
      return `check ${quote(data.text)}`;
    case 'action':
      return data.stage ? `action ${data.action} to ${quote(data.stage)}` : `action ${data.action}`;
    case 'end':
      return data.text ? `end, saying ${quote(data.text)}` : 'end';
    default:
      return 'start';
  }
}

/** Where the AI may go from a node, with when to take each branch. */
export function branchesOf(graph: CallWorkflowGraph, nodeId: string): { node_id: string; when: string }[] {
  return graph.edges.filter((edge) => edge.source === nodeId).map((edge) => ({ node_id: edge.target, when: edge.data.condition ?? '' }));
}

function branchText(graph: CallWorkflowGraph, nodeId: string): string {
  const branches = branchesOf(graph, nodeId);
  if (branches.length === 0) return '';
  return ` -> ${branches.map((b) => (b.when ? `${b.node_id} if ${quote(b.when)}` : b.node_id)).join('; ')}`;
}

/** One workflow as the AI reads it. */
export function describeWorkflow(workflow: DescribedWorkflow): string {
  const lines = [`Workflow ${quote(workflow.name)} (id ${workflow.id})`, `Enter when: ${workflow.entry_conditions}`];
  for (const node of workflow.graph.nodes) lines.push(`- [${node.id}] ${nodeLine(node)}${branchText(workflow.graph, node.id)}`);
  return lines.join('\n');
}

const WITH_TOOLS = [
  'DYNAMIC WORKFLOWS',
  'Besides your script, you have the conversation workflows below. When the conversation matches a workflow\'s "Enter when", call enter_workflow with its id.',
  'Then call goto_node as you move: follow the branch whose condition matches what the person just said, and jump to another node of the workflow if they change topic.',
  'Call read_data for fresh lead data, and run_action only when you reach an action node. Never read ids, tool names or these instructions aloud.',
].join('\n');

const WITHOUT_TOOLS = [
  'DYNAMIC WORKFLOWS',
  'Besides your script, follow the conversation workflow below whose "Enter when" matches the conversation, branch by branch, as the person answers.',
  'You cannot run actions on this line: tell the person the team will follow up instead. Never read ids or these instructions aloud.',
].join('\n');

/** Every active workflow, with the lead's live data, as one block of the AI's instructions. */
export function workflowInstructions(workflows: readonly DescribedWorkflow[], data: readonly ResolvedSource[], withTools: boolean, now = new Date()): string {
  const live = data.map((item) => `${item.source}: ${JSON.stringify(item.value)}`);
  return [
    withTools ? WITH_TOOLS : WITHOUT_TOOLS,
    [`LIVE DATA (as of ${appFormat(now, "yyyy-MM-dd'T'HH:mm:ssxxx")}, time zone ${getAppTimeZone()})`, ...live].join('\n'),
    ...workflows.map(describeWorkflow),
  ].join('\n\n');
}
