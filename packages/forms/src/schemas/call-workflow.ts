import { z } from 'zod';

import type { Translate } from './translate';

/**
 * CRM › AI Call Prompts › Dynamic Content: a conversation drawn as a graph
 * (React Flow's own JSON) that the AI agent enters and walks during a call.
 * The allow-lists, limits and per-step rules below are the server's
 * (server/src/modules/crm/callWorkflow/callWorkflow.constants.ts and
 * callWorkflow.graph.ts), shared by the CRM portal and the Duncit CRM app so
 * both refuse the same drawing with the same sentence before it is sent.
 * The drawing-wide rules live in ./call-workflow-graph.
 */

/** The three allow-lists in one place: step types (also React Flow's node type names), data sources and actions. */
const ALLOWED = {
  nodeTypes: ['start', 'say', 'ask', 'data', 'condition', 'action', 'end'],
  dataSources: ['lead_profile', 'previous_calls', 'lead_stage', 'notes', 'agent_profile'],
  actions: ['set_lead_stage', 'schedule_callback', 'add_note'],
} as const;

export const CALL_WORKFLOW_NODE_TYPES = ALLOWED.nodeTypes;
export const CALL_WORKFLOW_DATA_SOURCES = ALLOWED.dataSources;
export const CALL_WORKFLOW_ACTIONS = ALLOWED.actions;
export type CallWorkflowNodeType = (typeof ALLOWED.nodeTypes)[number];
export type CallWorkflowDataSource = (typeof ALLOWED.dataSources)[number];
export type CallWorkflowAction = (typeof ALLOWED.actions)[number];

/** Sizes: steps and arrows per drawing, characters per field, and a callback at most 90 days ahead. */
export const CALL_WORKFLOW_LIMITS = { nodes: 60, edges: 150, id: 64, name: 120, label: 120, condition: 300, description: 1000, entryConditions: 1000, text: 1000, callbackHours: 90 * 24 } as const;

/** The callback delay the server uses when neither the step nor the AI gives one. */
export const CALL_WORKFLOW_DEFAULT_CALLBACK_HOURS = 24;

const keysOf = <T extends string>(values: readonly T[], prefix: string) =>
  Object.fromEntries(values.map((value) => [value, `${prefix}.${value}`])) as Readonly<Record<T, string>>;

/** The name of each step type, its one-line hint, each data source and each action. */
export const CALL_WORKFLOW_NODE_TYPE_KEYS = keysOf(CALL_WORKFLOW_NODE_TYPES, 'crm.callWorkflow.nodeTypes');
export const CALL_WORKFLOW_NODE_HINT_KEYS = keysOf(CALL_WORKFLOW_NODE_TYPES, 'crm.callWorkflow.nodeHints');
export const CALL_WORKFLOW_DATA_SOURCE_KEYS = keysOf(CALL_WORKFLOW_DATA_SOURCES, 'crm.callWorkflow.sources');
export const CALL_WORKFLOW_ACTION_KEYS = keysOf(CALL_WORKFLOW_ACTIONS, 'crm.callWorkflow.actions');

export const isCallWorkflowNodeType = (value: unknown): value is CallWorkflowNodeType =>
  CALL_WORKFLOW_NODE_TYPES.includes(value as CallWorkflowNodeType);

/** A step's settings as the server stores them; which fields matter depends on the type. */
export interface CallWorkflowNodeData {
  label?: string | null;
  text?: string | null;
  source?: CallWorkflowDataSource | null;
  action?: CallWorkflowAction | null;
  stage?: string | null;
  note?: string | null;
  callback_in_hours?: number | null;
}

export interface CallWorkflowNodeDraft {
  id: string;
  type: CallWorkflowNodeType;
  position: { x: number; y: number };
  data: CallWorkflowNodeData;
}

export interface CallWorkflowEdgeDraft {
  id: string;
  source: string;
  target: string;
  data?: { condition?: string | null } | null;
}

export interface CallWorkflowGraphDraft {
  nodes: CallWorkflowNodeDraft[];
  edges: CallWorkflowEdgeDraft[];
}

/** One problem, at the same `field` path the server's BAD_USER_INPUT `extensions.fields` use. */
export interface CallWorkflowIssue {
  field: string;
  message: string;
}

/** The field a step type cannot do without, and the key of the sentence asking for it. */
export const CALL_WORKFLOW_REQUIRED: Readonly<Partial<Record<CallWorkflowNodeType, { field: 'text' | 'source' | 'action'; key: string }>>> = {
  say: { field: 'text', key: 'crm.callWorkflow.validation.sayText' },
  ask: { field: 'text', key: 'crm.callWorkflow.validation.askText' },
  condition: { field: 'text', key: 'crm.callWorkflow.validation.conditionText' },
  data: { field: 'source', key: 'crm.callWorkflow.validation.dataSource' },
  action: { field: 'action', key: 'crm.callWorkflow.validation.actionAction' },
};

/** Whether a step of this type has a text line: say, ask and condition need one, an end may close with one. */
export const callWorkflowHasText = (type: CallWorkflowNodeType) => type === 'say' || type === 'ask' || type === 'condition' || type === 'end';

const max = (t: Translate, key: string, limit: number) => t(`crm.callWorkflow.validation.${key}`, { vars: { max: limit } });

/** The side panel's form for one step. Empty selects are '' and a blank delay is null. */
export const makeCallWorkflowNodeSchema = (t: Translate) =>
  z
    .object({
      type: z.enum(CALL_WORKFLOW_NODE_TYPES),
      label: z.string().trim().max(CALL_WORKFLOW_LIMITS.label, max(t, 'labelTooLong', CALL_WORKFLOW_LIMITS.label)),
      text: z.string().trim().max(CALL_WORKFLOW_LIMITS.text, max(t, 'textTooLong', CALL_WORKFLOW_LIMITS.text)),
      source: z.union([z.enum(CALL_WORKFLOW_DATA_SOURCES), z.literal('')]),
      action: z.union([z.enum(CALL_WORKFLOW_ACTIONS), z.literal('')]),
      stage: z.string().trim().max(CALL_WORKFLOW_LIMITS.label, max(t, 'stageTooLong', CALL_WORKFLOW_LIMITS.label)),
      note: z.string().trim().max(CALL_WORKFLOW_LIMITS.text, max(t, 'noteTooLong', CALL_WORKFLOW_LIMITS.text)),
      callback_in_hours: z
        .number({ message: max(t, 'callbackHours', CALL_WORKFLOW_LIMITS.callbackHours) })
        .int(max(t, 'callbackHours', CALL_WORKFLOW_LIMITS.callbackHours))
        .min(1, max(t, 'callbackHours', CALL_WORKFLOW_LIMITS.callbackHours))
        .max(CALL_WORKFLOW_LIMITS.callbackHours, max(t, 'callbackHours', CALL_WORKFLOW_LIMITS.callbackHours))
        .nullable(),
    })
    .superRefine((values, ctx) => {
      const rule = CALL_WORKFLOW_REQUIRED[values.type];
      if (rule && !values[rule.field]) ctx.addIssue({ code: 'custom', path: [rule.field], message: t(rule.key) });
      if (values.type === 'action' && values.action === 'set_lead_stage' && !values.stage) {
        ctx.addIssue({ code: 'custom', path: ['stage'], message: t('crm.callWorkflow.validation.actionStage') });
      }
    });

export type CallWorkflowNodeValues = z.infer<ReturnType<typeof makeCallWorkflowNodeSchema>>;

/** A step's stored settings as the form's values. */
export const callWorkflowNodeValues = (type: CallWorkflowNodeType, data: CallWorkflowNodeData): CallWorkflowNodeValues => ({
  type,
  label: data.label ?? '',
  text: data.text ?? '',
  source: data.source ?? '',
  action: data.action ?? '',
  stage: data.stage ?? '',
  note: data.note ?? '',
  callback_in_hours: data.callback_in_hours ?? null,
});

const filled = (value: string) => (value.trim() ? value.trim() : undefined);

/** The form's values as a step's settings: only the fields its type uses, blanks left out. */
export function callWorkflowNodeData(values: CallWorkflowNodeValues): CallWorkflowNodeData {
  const data: CallWorkflowNodeData = { label: filled(values.label) };
  if (callWorkflowHasText(values.type)) data.text = filled(values.text);
  if (values.type === 'data') data.source = values.source || undefined;
  if (values.type === 'action') {
    data.action = values.action || undefined;
    data.stage = values.action === 'set_lead_stage' ? filled(values.stage) : undefined;
    data.note = values.action === 'set_lead_stage' ? undefined : filled(values.note);
    data.callback_in_hours = values.action === 'schedule_callback' ? (values.callback_in_hours ?? undefined) : undefined;
  }
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) as CallWorkflowNodeData;
}

/** An arrow's condition: when to take it, in plain words. */
export const makeCallWorkflowEdgeSchema = (t: Translate) =>
  z.object({ condition: z.string().trim().max(CALL_WORKFLOW_LIMITS.condition, max(t, 'conditionTooLong', CALL_WORKFLOW_LIMITS.condition)) });

export type CallWorkflowEdgeValues = z.infer<ReturnType<typeof makeCallWorkflowEdgeSchema>>;

/** The workflow's own fields: its name, what it is for, when the AI should pick it, and the switch. */
export const makeCallWorkflowDetailsSchema = (t: Translate) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('crm.callWorkflow.validation.nameRequired'))
      .max(CALL_WORKFLOW_LIMITS.name, max(t, 'nameTooLong', CALL_WORKFLOW_LIMITS.name)),
    description: z.string().trim().max(CALL_WORKFLOW_LIMITS.description, max(t, 'descriptionTooLong', CALL_WORKFLOW_LIMITS.description)),
    entry_conditions: z
      .string()
      .trim()
      .min(1, t('crm.callWorkflow.validation.entryRequired'))
      .max(CALL_WORKFLOW_LIMITS.entryConditions, max(t, 'entryTooLong', CALL_WORKFLOW_LIMITS.entryConditions)),
    is_active: z.boolean(),
  });

export type CallWorkflowDetailsValues = z.infer<ReturnType<typeof makeCallWorkflowDetailsSchema>>;

export const callWorkflowDetailsDefaults: CallWorkflowDetailsValues = { name: '', description: '', entry_conditions: '', is_active: true };

/** A new drawing: just the start step, for the first step to hang off. */
export const newCallWorkflowGraph = (): CallWorkflowGraphDraft => ({
  nodes: [{ id: 'start', type: 'start', position: { x: 0, y: 0 }, data: {} }],
  edges: [],
});

/** The first free `<prefix>_<n>` id, so a new step or arrow never reuses one in the drawing. */
export function nextCallWorkflowId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  let n = 1;
  while (used.has(`${prefix}_${n}`)) n += 1;
  return `${prefix}_${n}`;
}

/** The values as saveCrmCallWorkflow takes them: no id creates, an id replaces. */
export const toSaveCallWorkflowInput = (details: CallWorkflowDetailsValues, graph: CallWorkflowGraphDraft, id?: string | null) => ({
  ...(id ? { id } : {}),
  name: details.name.trim(),
  description: details.description.trim(),
  entry_conditions: details.entry_conditions.trim(),
  is_active: details.is_active,
  graph: {
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { x: node.position.x, y: node.position.y },
      data: callWorkflowNodeData(callWorkflowNodeValues(node.type, node.data)),
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: edge.data?.condition?.trim() ? { condition: edge.data.condition.trim() } : {},
    })),
  },
});

export type SaveCallWorkflowInput = ReturnType<typeof toSaveCallWorkflowInput>;
