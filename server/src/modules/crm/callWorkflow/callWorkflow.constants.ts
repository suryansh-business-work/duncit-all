/**
 * Dynamic Content for CRM AI calls: a conversation drawn as a graph in the
 * CRM (React Flow), which the AI agent enters and walks during a call. The
 * lists below are the allow-lists: a node can only be one of these types, a
 * data node can only read one of these sources, and an action node can only
 * run one of these actions, each through the CRM service that owns it.
 */

export const CALL_WORKFLOW_NODE_TYPES = ['start', 'say', 'ask', 'data', 'condition', 'action', 'end'] as const;
export type CallWorkflowNodeType = (typeof CALL_WORKFLOW_NODE_TYPES)[number];

export const CALL_WORKFLOW_DATA_SOURCES = ['lead_profile', 'previous_calls', 'lead_stage', 'notes', 'agent_profile'] as const;
export type CallWorkflowDataSource = (typeof CALL_WORKFLOW_DATA_SOURCES)[number];

export const CALL_WORKFLOW_ACTIONS = ['set_lead_stage', 'schedule_callback', 'add_note'] as const;
export type CallWorkflowAction = (typeof CALL_WORKFLOW_ACTIONS)[number];

export const CALL_WORKFLOW_LIMITS = {
  /** Nodes and arrows one drawing may hold: enough for a real script, small enough to describe to the model. */
  nodes: 60,
  edges: 150,
  name: 120,
  description: 1000,
  entry_conditions: 1000,
  node_id: 64,
  label: 120,
  text: 1000,
  condition: 300,
  /** Active workflows offered to one call. */
  per_call: 10,
  /** Model rounds of tool calls inside one reply. */
  tool_rounds: 3,
  previous_calls: 5,
  recent_notes: 5,
  /** A scheduled callback can be at most this far ahead. */
  callback_max_days: 90,
} as const;

/** The default callback delay when neither the node nor the AI gives one. */
export const DEFAULT_CALLBACK_HOURS = 24;
