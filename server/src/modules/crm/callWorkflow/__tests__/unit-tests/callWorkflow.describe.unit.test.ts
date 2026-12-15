/**
 * What the AI reads about a workflow: one short line per node with where it
 * may go next and when, the entry conditions, and the lead's live data —
 * worded for a call with tools (the realtime agent) or without (Twilio).
 */
jest.mock('@utils/app-time', () => ({ appFormat: jest.fn(() => '2026-12-16T10:00:00+05:30'), getAppTimeZone: jest.fn(() => 'Asia/Kolkata') }));

import { branchesOf, describeWorkflow, nodeLine, workflowInstructions, type DescribedWorkflow } from '../../callWorkflow.describe';
import type { CallWorkflowNode } from '../../callWorkflow.graph';

const n = (id: string, type: CallWorkflowNode['type'], data: CallWorkflowNode['data'] = {}): CallWorkflowNode => ({ id, type, position: { x: 0, y: 0 }, data });

const workflow: DescribedWorkflow = {
  id: 'wf1',
  name: 'Venue "follow up"',
  entry_conditions: 'The venue asked us to call back',
  graph: {
    nodes: [n('s', 'start'), n('q', 'ask', { text: 'Is the hall free on weekends?' }), n('won', 'action', { action: 'set_lead_stage', stage: 'Won' }), n('bye', 'end')],
    edges: [
      { id: '1', source: 's', target: 'q', data: {} },
      { id: '2', source: 'q', target: 'won', data: { condition: 'yes' } },
      { id: '3', source: 'q', target: 'bye', data: { condition: 'no' } },
    ],
  },
};

describe('nodeLine', () => {
  it('says what each node type asks of the AI', () => {
    expect(nodeLine(n('a', 'start'))).toBe('start');
    expect(nodeLine(n('a', 'say', { text: 'Namaste' }))).toBe('say "Namaste"');
    expect(nodeLine(n('a', 'ask', { text: 'Kab free hain?' }))).toBe('ask "Kab free hain?"');
    expect(nodeLine(n('a', 'data', { source: 'previous_calls' }))).toBe('read previous_calls');
    expect(nodeLine(n('a', 'condition', { text: 'stage is New' }))).toBe('check "stage is New"');
    expect(nodeLine(n('a', 'action', { action: 'add_note' }))).toBe('action add_note');
    expect(nodeLine(n('a', 'action', { action: 'set_lead_stage', stage: 'Won' }))).toBe('action set_lead_stage to "Won"');
    expect(nodeLine(n('a', 'end'))).toBe('end');
    expect(nodeLine(n('a', 'end', { text: 'Thank you' }))).toBe('end, saying "Thank you"');
  });

  it('never lets a quote in the drawing break the line', () => {
    expect(nodeLine(n('a', 'say', { text: 'Say "hi"' }))).toBe('say "Say \'hi\'"');
    expect(nodeLine(n('a', 'say'))).toBe('say ""');
  });
});

describe('branchesOf / describeWorkflow', () => {
  it('lists the ways out of a node with when to take each', () => {
    expect(branchesOf(workflow.graph, 'q')).toEqual([
      { node_id: 'won', when: 'yes' },
      { node_id: 'bye', when: 'no' },
    ]);
    expect(branchesOf(workflow.graph, 's')).toEqual([{ node_id: 'q', when: '' }]);
    expect(branchesOf(workflow.graph, 'bye')).toEqual([]);
  });

  it('describes a workflow in one line per node', () => {
    expect(describeWorkflow(workflow).split('\n')).toEqual([
      'Workflow "Venue \'follow up\'" (id wf1)',
      'Enter when: The venue asked us to call back',
      '- [s] start -> q',
      '- [q] ask "Is the hall free on weekends?" -> won if "yes"; bye if "no"',
      '- [won] action set_lead_stage to "Won"',
      '- [bye] end',
    ]);
  });
});

describe('workflowInstructions', () => {
  const data = [{ source: 'lead_profile' as const, value: { found: true, name: 'Asha Hall' } }];

  it('tells a call with tools how to enter, move, read and act, with the live data and every workflow', () => {
    const text = workflowInstructions([workflow], data, true, new Date('2026-12-16T04:30:00Z'));
    expect(text).toContain('call enter_workflow with its id');
    expect(text).toContain('LIVE DATA (as of 2026-12-16T10:00:00+05:30, time zone Asia/Kolkata)\nlead_profile: {"found":true,"name":"Asha Hall"}');
    expect(text).toContain('Enter when: The venue asked us to call back');
  });

  it('tells a call without tools to follow the branches itself and not to promise actions', () => {
    const text = workflowInstructions([workflow], data, false);
    expect(text).not.toContain('enter_workflow');
    expect(text).toContain('You cannot run actions on this line');
  });
});
