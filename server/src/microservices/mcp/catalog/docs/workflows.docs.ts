import { WORKFLOW_LIMITS } from '@modules/ai/workflow/workflow.constants';
import type { ArgDoc, FieldDocs } from '../field-docs';

/** Workflows: the limits the console's forms enforce, and where an id comes from. */
const WORKFLOW_ID = 'A workflow id from workflows_workflows_table.';
const RUN_ID = 'A run id from workflows_workflow_runs_table.';
const NODE_ID = 'A step id from workflows_workflow.';
const EXIT = 'An exit of that step (its exits in workflows_workflow). Its first one when left out.';
const CONFIG = 'The settings as a JSON object, e.g. {"tool":"support_tickets","args":{"status":"OPEN"}}. Read workflows_workflow_node_kinds first.';
const DAYS: ArgDoc = { text: 'How many days back. Default 30.', minimum: 1, maximum: 365 };
const REQUEST: ArgDoc = { minLength: 10, maxLength: 6000 };

const details = {
  'input.name': { text: 'Its name.', minLength: 2, maxLength: WORKFLOW_LIMITS.nameMax },
  'input.description': { text: 'What it does.', maxLength: WORKFLOW_LIMITS.descriptionMax },
  'input.tags': 'Words to find it by, 10 at most.',
  'input.approval_mode': 'When a change waits for a person. Default RISKY. TRUSTED is chosen by a person in the console only.',
  'input.concurrency': 'What starting it does while a run is still going. Default SKIP.',
  'input.max_minutes': { text: 'Minutes of work after which a run is stopped. Default 30.', minimum: 1, maximum: WORKFLOW_LIMITS.maxRunMinutes },
  'input.notify_on_failure': 'Tell the owner when a run fails. Default true.',
} as const;

const graph = {
  'graph.nodes': `The steps, ${WORKFLOW_LIMITS.maxNodes} at most. Exactly one is a start.`,
  'graph.nodes[].config_json': CONFIG,
  'graph.edges': 'The arrows. They never go round in a circle: repeat with a loop.',
  'graph.note': { text: 'What changed, for the version list.', maxLength: 300 },
} as const;

export const WORKFLOW_DOCS: FieldDocs = {
  'QUERY:workflowDashboard': { args: { days: DAYS } },
  'QUERY:workflow': { args: { id: WORKFLOW_ID } },
  'QUERY:workflowTools': { args: { search: 'What you want to do, in a few words.', category: 'A key from workflows_workflow_tool_categories.', page_size: { text: 'Rows a page. Default 25.', minimum: 1, maximum: 100 } } },
  'QUERY:workflowTool': { args: { name: 'A tool name from workflows_workflow_tools.' } },
  'QUERY:workflowVersions': { args: { workflow_id: WORKFLOW_ID } },
  'QUERY:workflowNodeStats': { args: { workflow_id: WORKFLOW_ID } },
  'QUERY:workflowNodeExecutions': { args: { workflow_id: WORKFLOW_ID, node_id: NODE_ID, limit: { text: 'How many. Default 20.', minimum: 1, maximum: 100 } } },
  'QUERY:workflowInsights': { args: { workflow_id: WORKFLOW_ID, days: DAYS } },
  'QUERY:workflowImprovements': { args: { workflow_id: WORKFLOW_ID } },
  'QUERY:workflowRun': { args: { id: RUN_ID } },
  'QUERY:workflowRunStep': { args: { id: 'A step id from workflows_workflow_run.' } },
  'QUERY:workflowRunRevertPlan': { args: { run_id: RUN_ID } },
  'QUERY:workflowCronPreview': { args: { cron: 'Five fields: minute hour day month weekday.', timezone: 'An IANA name. The app time zone when left out.' } },
  'MUTATION:createWorkflow': { args: { ...details, graph: 'The whole drawing. Leave it out for a draft with only a Start.', ...graph } },
  'MUTATION:updateWorkflow': { args: { id: WORKFLOW_ID, ...details } },
  'MUTATION:saveWorkflowGraph': { args: { id: WORKFLOW_ID, expected_version: 'The version you read. Refused when somebody changed it since.', ...graph } },
  'MUTATION:addWorkflowNode': { args: { workflow_id: WORKFLOW_ID, 'input.config_json': CONFIG, 'input.after_node_id': NODE_ID, 'input.after_exit': EXIT } },
  'MUTATION:updateWorkflowNode': { args: { workflow_id: WORKFLOW_ID, node_id: NODE_ID, 'input.config_json': CONFIG } },
  'MUTATION:removeWorkflowNode': { args: { workflow_id: WORKFLOW_ID, node_id: NODE_ID, bridge: 'Connect what was before it to what was after. Default false.' } },
  'MUTATION:connectWorkflowNodes': { args: { workflow_id: WORKFLOW_ID, source: NODE_ID, target: NODE_ID, exit: EXIT } },
  'MUTATION:disconnectWorkflowNodes': { args: { workflow_id: WORKFLOW_ID, source: NODE_ID, target: NODE_ID, exit: 'Only the arrow by this exit. Every arrow between the two when left out.' } },
  'MUTATION:setWorkflowStatus': { args: { id: WORKFLOW_ID } },
  'MUTATION:createWorkflowFromTemplate': { args: { key: 'A key from workflows_workflow_templates.', name: { text: 'Its name. The template’s when left out.', maxLength: WORKFLOW_LIMITS.nameMax } } },
  'MUTATION:generateWorkflow': { args: { request: { text: 'What it should do, in words.', ...REQUEST } } },
  'MUTATION:reviseWorkflow': { args: { id: WORKFLOW_ID, request: { text: 'What to change, in words.', ...REQUEST } } },
  'MUTATION:runWorkflow': { args: { 'input.workflow_id': WORKFLOW_ID, 'input.inputs_json': 'The inputs as a JSON object, e.g. {"city":"Lucknow"}. Its inputs are in workflows_workflow.' } },
  'MUTATION:pauseWorkflowRun': { args: { id: RUN_ID } },
  'MUTATION:resumeWorkflowRun': { args: { id: RUN_ID } },
  'MUTATION:stopWorkflowRun': { args: { id: RUN_ID, mode: 'AFTER_STEP lets the step it is on finish. Default NOW.' } },
  'MUTATION:retryWorkflowRun': { args: { id: RUN_ID, mode: 'RETRY does the failed step again, SKIP goes on without it. Default RETRY.' } },
  'MUTATION:rerunWorkflow': { args: { run_id: RUN_ID } },
  'MUTATION:revertWorkflowRun': { args: { id: RUN_ID } },
  'MUTATION:createWorkflowSchedule': { args: { 'input.workflow_id': WORKFLOW_ID } },
  'MUTATION:reviewWorkflowDecision': { args: { id: 'A decision id from workflows_workflow_decisions_table.', 'input.better_choice': { maxLength: 500 }, 'input.lesson': { maxLength: 1000 } } },
  'MUTATION:createWorkflowLesson': { args: { 'input.text': { text: 'What to do next time.', minLength: 5, maxLength: 1000 } } },
  'MUTATION:rateWorkflow': { args: { 'input.workflow_id': WORKFLOW_ID, 'input.run_id': RUN_ID, 'input.stars': { text: 'What the user said, 1 to 5.', minimum: 1, maximum: 5 }, 'input.comment': { text: 'What the user said.', maxLength: 1000 } } },
  'MUTATION:improveWorkflow': { args: { workflow_id: WORKFLOW_ID } },
};
