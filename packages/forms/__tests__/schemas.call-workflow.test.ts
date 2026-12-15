/**
 * CRM › AI Call Prompts › Dynamic Content — the step, arrow and workflow
 * forms the CRM portal and the Duncit CRM app share. Assertions are on KEYS.
 */
import { describe, expect, it } from 'vitest';

import {
  CALL_WORKFLOW_ACTION_KEYS,
  CALL_WORKFLOW_DATA_SOURCE_KEYS,
  CALL_WORKFLOW_LIMITS,
  CALL_WORKFLOW_NODE_HINT_KEYS,
  CALL_WORKFLOW_NODE_TYPE_KEYS,
  callWorkflowDetailsDefaults,
  callWorkflowHasText,
  callWorkflowNodeData,
  callWorkflowNodeValues,
  isCallWorkflowNodeType,
  makeCallWorkflowDetailsSchema,
  makeCallWorkflowEdgeSchema,
  makeCallWorkflowNodeSchema,
  newCallWorkflowGraph,
  nextCallWorkflowId,
  toSaveCallWorkflowInput,
  type CallWorkflowNodeType,
  type CallWorkflowNodeValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const nodeSchema = makeCallWorkflowNodeSchema(t);
const blank = (type: CallWorkflowNodeType, over: Partial<CallWorkflowNodeValues> = {}): CallWorkflowNodeValues => ({
  ...callWorkflowNodeValues(type, {}),
  ...over,
});
const nodeIssues = (values: CallWorkflowNodeValues) => {
  const result = nodeSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('call workflow label keys', () => {
  it('names every step type, hint, source and action under crm.callWorkflow', () => {
    expect(CALL_WORKFLOW_NODE_TYPE_KEYS.ask).toBe('crm.callWorkflow.nodeTypes.ask');
    expect(CALL_WORKFLOW_NODE_HINT_KEYS.end).toBe('crm.callWorkflow.nodeHints.end');
    expect(CALL_WORKFLOW_DATA_SOURCE_KEYS.previous_calls).toBe('crm.callWorkflow.sources.previous_calls');
    expect(CALL_WORKFLOW_ACTION_KEYS.set_lead_stage).toBe('crm.callWorkflow.actions.set_lead_stage');
  });

  it('knows its own step types only', () => {
    expect(isCallWorkflowNodeType('condition')).toBe(true);
    expect(isCallWorkflowNodeType('webhook')).toBe(false);
    expect(isCallWorkflowNodeType(null)).toBe(false);
  });

  it('gives say, ask, condition and end a text line, and no other type', () => {
    expect(['start', 'say', 'ask', 'data', 'condition', 'action', 'end'].filter((type) => callWorkflowHasText(type as CallWorkflowNodeType))).toEqual([
      'say',
      'ask',
      'condition',
      'end',
    ]);
  });
});

describe('makeCallWorkflowNodeSchema', () => {
  it('asks each type for the field it cannot do without', () => {
    expect(nodeIssues(blank('say'))).toEqual([['text', 'crm.callWorkflow.validation.sayText']]);
    expect(nodeIssues(blank('ask', { text: '   ' }))).toEqual([['text', 'crm.callWorkflow.validation.askText']]);
    expect(nodeIssues(blank('condition'))).toEqual([['text', 'crm.callWorkflow.validation.conditionText']]);
    expect(nodeIssues(blank('data'))).toEqual([['source', 'crm.callWorkflow.validation.dataSource']]);
    expect(nodeIssues(blank('action'))).toEqual([['action', 'crm.callWorkflow.validation.actionAction']]);
    expect(nodeIssues(blank('start'))).toEqual([]);
    expect(nodeIssues(blank('end'))).toEqual([]);
  });

  it('needs a stage only on a set_lead_stage action', () => {
    expect(nodeIssues(blank('action', { action: 'set_lead_stage' }))).toEqual([['stage', 'crm.callWorkflow.validation.actionStage']]);
    expect(nodeIssues(blank('action', { action: 'set_lead_stage', stage: 'Qualified' }))).toEqual([]);
    expect(nodeIssues(blank('action', { action: 'add_note' }))).toEqual([]);
  });

  it('accepts texts up to the limit and refuses one character more', () => {
    const { text, label } = CALL_WORKFLOW_LIMITS;
    expect(nodeIssues(blank('say', { text: 'a'.repeat(text) }))).toEqual([]);
    expect(nodeIssues(blank('say', { text: 'a'.repeat(text + 1) }))).toEqual([['text', `crm.callWorkflow.validation.textTooLong:{"max":${text}}`]]);
    expect(nodeIssues(blank('end', { label: 'a'.repeat(label + 1) }))).toEqual([['label', `crm.callWorkflow.validation.labelTooLong:{"max":${label}}`]]);
    expect(nodeIssues(blank('action', { action: 'add_note', note: 'a'.repeat(text + 1) }))).toEqual([['note', `crm.callWorkflow.validation.noteTooLong:{"max":${text}}`]]);
    expect(nodeIssues(blank('action', { action: 'set_lead_stage', stage: 'a'.repeat(label + 1) }))).toEqual([
      ['stage', `crm.callWorkflow.validation.stageTooLong:{"max":${label}}`],
    ]);
  });

  it('takes a callback delay of 1 to 2160 whole hours, or none', () => {
    const message = `crm.callWorkflow.validation.callbackHours:{"max":${CALL_WORKFLOW_LIMITS.callbackHours}}`;
    const callback = (hours: number | null) => nodeIssues(blank('action', { action: 'schedule_callback', callback_in_hours: hours }));
    expect(callback(null)).toEqual([]);
    expect(callback(1)).toEqual([]);
    expect(callback(2160)).toEqual([]);
    expect(callback(0)).toEqual([['callback_in_hours', message]]);
    expect(callback(2161)).toEqual([['callback_in_hours', message]]);
    expect(callback(1.5)).toEqual([['callback_in_hours', message]]);
  });
});

describe('callWorkflowNodeValues and callWorkflowNodeData', () => {
  it('fills the form from stored settings, blanks for what is missing', () => {
    expect(callWorkflowNodeValues('data', { source: 'notes' })).toEqual({
      type: 'data',
      label: '',
      text: '',
      source: 'notes',
      action: '',
      stage: '',
      note: '',
      callback_in_hours: null,
    });
  });

  it('keeps only the fields the type uses, trimmed, and drops blanks', () => {
    expect(callWorkflowNodeData(blank('say', { label: ' Hi ', text: ' Hello there ', source: 'notes' }))).toEqual({ label: 'Hi', text: 'Hello there' });
    expect(callWorkflowNodeData(blank('start', { text: 'ignored' }))).toEqual({});
    expect(callWorkflowNodeData(blank('data', { source: 'lead_stage' }))).toEqual({ source: 'lead_stage' });
    expect(callWorkflowNodeData(blank('data'))).toEqual({});
  });

  it('keeps the stage for set_lead_stage, the note for the others and the delay for a callback', () => {
    const all = { stage: ' Won ', note: ' Ring back ', callback_in_hours: 48 };
    expect(callWorkflowNodeData(blank('action', { action: 'set_lead_stage', ...all }))).toEqual({ action: 'set_lead_stage', stage: 'Won' });
    expect(callWorkflowNodeData(blank('action', { action: 'schedule_callback', ...all }))).toEqual({
      action: 'schedule_callback',
      note: 'Ring back',
      callback_in_hours: 48,
    });
    expect(callWorkflowNodeData(blank('action', { action: 'add_note', ...all }))).toEqual({ action: 'add_note', note: 'Ring back' });
    expect(callWorkflowNodeData(blank('action', { action: 'schedule_callback' }))).toEqual({ action: 'schedule_callback' });
    expect(callWorkflowNodeData(blank('action'))).toEqual({});
  });
});

describe('makeCallWorkflowEdgeSchema', () => {
  const edge = makeCallWorkflowEdgeSchema(t);
  it('trims a condition and refuses one over 300 characters', () => {
    expect(edge.parse({ condition: ' If yes ' })).toEqual({ condition: 'If yes' });
    expect(edge.safeParse({ condition: '' }).success).toBe(true);
    const result = edge.safeParse({ condition: 'a'.repeat(CALL_WORKFLOW_LIMITS.condition + 1) });
    expect(result.success ? null : result.error.issues[0].message).toBe(`crm.callWorkflow.validation.conditionTooLong:{"max":300}`);
  });
});

describe('makeCallWorkflowDetailsSchema', () => {
  const details = makeCallWorkflowDetailsSchema(t);
  const messages = (over: Record<string, unknown>) => {
    const result = details.safeParse({ ...callWorkflowDetailsDefaults, name: 'Venue', entry_conditions: 'A venue owner', ...over });
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  it('starts blank and active', () => {
    expect(callWorkflowDetailsDefaults).toEqual({ name: '', description: '', entry_conditions: '', is_active: true });
  });

  it('needs a name and entry conditions, within their limits', () => {
    expect(messages({})).toEqual([]);
    expect(messages({ name: '  ' })).toEqual(['crm.callWorkflow.validation.nameRequired']);
    expect(messages({ entry_conditions: '' })).toEqual(['crm.callWorkflow.validation.entryRequired']);
    expect(messages({ name: 'a'.repeat(121) })).toEqual(['crm.callWorkflow.validation.nameTooLong:{"max":120}']);
    expect(messages({ description: 'a'.repeat(1001) })).toEqual(['crm.callWorkflow.validation.descriptionTooLong:{"max":1000}']);
    expect(messages({ entry_conditions: 'a'.repeat(1001) })).toEqual(['crm.callWorkflow.validation.entryTooLong:{"max":1000}']);
  });
});

describe('building a workflow', () => {
  it('starts a new drawing with only the start step', () => {
    expect(newCallWorkflowGraph()).toEqual({ nodes: [{ id: 'start', type: 'start', position: { x: 0, y: 0 }, data: {} }], edges: [] });
  });

  it('picks the first free numbered id', () => {
    expect(nextCallWorkflowId('say', [])).toBe('say_1');
    expect(nextCallWorkflowId('say', ['say_1', 'say_2', 'ask_3'])).toBe('say_3');
  });

  it('builds the save input: trimmed, cleaned, with the id only when editing', () => {
    const graph = {
      nodes: [
        { id: 'start', type: 'start' as const, position: { x: 1, y: 2 }, data: {} },
        { id: 'say_1', type: 'say' as const, position: { x: 3, y: 4 }, data: { text: ' Hello ', source: null } },
      ],
      edges: [
        { id: 'e_1', source: 'start', target: 'say_1', data: { condition: '  ' } },
        { id: 'e_2', source: 'say_1', target: 'start', data: { condition: ' If yes ' } },
        { id: 'e_3', source: 'say_1', target: 'start' },
      ],
    };
    const details = { name: ' Venue ', description: ' For venues ', entry_conditions: ' Owner picks up ', is_active: false };
    const input = toSaveCallWorkflowInput(details, graph);
    expect(input).toEqual({
      name: 'Venue',
      description: 'For venues',
      entry_conditions: 'Owner picks up',
      is_active: false,
      graph: {
        nodes: [
          { id: 'start', type: 'start', position: { x: 1, y: 2 }, data: {} },
          { id: 'say_1', type: 'say', position: { x: 3, y: 4 }, data: { text: 'Hello' } },
        ],
        edges: [
          { id: 'e_1', source: 'start', target: 'say_1', data: {} },
          { id: 'e_2', source: 'say_1', target: 'start', data: { condition: 'If yes' } },
          { id: 'e_3', source: 'say_1', target: 'start', data: {} },
        ],
      },
    });
    expect(toSaveCallWorkflowInput(details, graph, 'w1').id).toBe('w1');
  });
});
