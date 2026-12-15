/**
 * CRM › AI Call Prompts › Dynamic Content — the drawing-wide rules, at the
 * server's field paths and in the server's order (callWorkflow.graph.ts).
 */
import { describe, expect, it } from 'vitest';

import {
  CALL_WORKFLOW_LIMITS,
  callWorkflowGraphIssues,
  callWorkflowIssuesFrom,
  callWorkflowIssueTarget,
  callWorkflowReachable,
  type CallWorkflowEdgeDraft,
  type CallWorkflowGraphDraft,
  type CallWorkflowNodeData,
  type CallWorkflowNodeDraft,
  type CallWorkflowNodeType,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key).replace('crm.callWorkflow.validation.', '');

const node = (id: string, type: CallWorkflowNodeType, data: CallWorkflowNodeData = {}): CallWorkflowNodeDraft => ({ id, type, position: { x: 0, y: 0 }, data });
const edge = (id: string, source: string, target: string, condition?: string | null): CallWorkflowEdgeDraft => ({
  id,
  source,
  target,
  ...(condition === undefined ? {} : { data: { condition } }),
});

/** start → ask → (yes) say → end, (no) end. */
const valid = (): CallWorkflowGraphDraft => ({
  nodes: [node('start', 'start'), node('ask', 'ask', { text: 'Free on Sunday?' }), node('say', 'say', { text: 'Great' }), node('end', 'end')],
  edges: [edge('e1', 'start', 'ask'), edge('e2', 'ask', 'say', 'Yes'), edge('e3', 'ask', 'end', 'No'), edge('e4', 'say', 'end')],
});
const issues = (graph: CallWorkflowGraphDraft) => callWorkflowGraphIssues(graph, t).map((issue) => [issue.field, issue.message]);

describe('callWorkflowGraphIssues', () => {
  it('takes a sound drawing', () => {
    expect(issues(valid())).toEqual([]);
  });

  it('needs 2 to 60 steps and 1 to 150 arrows before anything else', () => {
    expect(issues({ nodes: [node('start', 'start')], edges: [] })).toEqual([
      ['graph.nodes', 'tooFewNodes'],
      ['graph.edges', 'tooFewEdges'],
    ]);
    const many = Array.from({ length: CALL_WORKFLOW_LIMITS.nodes + 1 }, (_, i) => node(`n${i}`, 'end'));
    const arrows = Array.from({ length: CALL_WORKFLOW_LIMITS.edges + 1 }, (_, i) => edge(`e${i}`, 'x', 'y'));
    expect(issues({ nodes: many, edges: arrows })).toEqual([
      ['graph.nodes', 'tooManyNodes:{"max":60}'],
      ['graph.edges', 'tooManyEdges:{"max":150}'],
    ]);
  });

  it('refuses a blank, too long or repeated id', () => {
    const graph = valid();
    graph.nodes.push(node('say', 'say', { text: 'Again' }));
    graph.edges[1].id = ' ';
    graph.edges[2].id = 'x'.repeat(CALL_WORKFLOW_LIMITS.id + 1);
    graph.edges[3].id = 'e1';
    expect(issues(graph)).toEqual([
      ['graph.nodes.4.id', 'duplicateId:{"id":"say"}'],
      ['graph.edges.1.id', 'idInvalid:{"max":64}'],
      ['graph.edges.2.id', 'idInvalid:{"max":64}'],
      ['graph.edges.3.id', 'duplicateId:{"id":"e1"}'],
    ]);
  });

  it('names the field each step is missing or has too long', () => {
    const graph = valid();
    graph.nodes.push(
      node('d', 'data'),
      node('a', 'action'),
      node('s', 'action', { action: 'set_lead_stage', stage: ' ' }),
      node('c', 'condition', { text: ' ', label: 'x'.repeat(121), note: 'x'.repeat(1001) }),
      node('long', 'say', { text: 'x'.repeat(1001) }),
    );
    expect(issues(graph)).toEqual([
      ['graph.nodes.4.data.source', 'dataSource'],
      ['graph.nodes.5.data.action', 'actionAction'],
      ['graph.nodes.6.data.stage', 'actionStage'],
      ['graph.nodes.7.data.text', 'conditionText'],
      ['graph.nodes.7.data.label', 'labelTooLong:{"max":120}'],
      ['graph.nodes.7.data.note', 'noteTooLong:{"max":1000}'],
      ['graph.nodes.8.data.text', 'textTooLong:{"max":1000}'],
    ]);
  });

  it('refuses arrows to missing steps, to themselves, into the start, out of an end, or with a long condition', () => {
    const graph = valid();
    graph.edges.push(
      edge('m1', 'ghost', 'say'),
      edge('m2', 'say', 'ghost'),
      edge('m3', 'say', 'say'),
      edge('m4', 'say', 'start'),
      edge('m5', 'end', 'say'),
      edge('m6', 'say', 'ask', 'x'.repeat(301)),
    );
    expect(issues(graph)).toEqual([
      ['graph.edges.4.source', 'noNode:{"id":"ghost"}'],
      ['graph.edges.5.target', 'noNode:{"id":"ghost"}'],
      ['graph.edges.6.target', 'selfLoop'],
      ['graph.edges.7.target', 'intoStart'],
      ['graph.edges.8.source', 'outOfEnd'],
      ['graph.edges.9.data.condition', 'conditionTooLong:{"max":300}'],
    ]);
  });

  it('asks for a condition on each arrow of a branching step, and refuses a second arrow between the same steps', () => {
    const graph = valid();
    graph.edges[2] = edge('e3', 'ask', 'end', '  ');
    graph.edges.push(edge('e5', 'ask', 'say', 'Maybe'));
    expect(issues(graph)).toEqual([
      ['graph.edges.2.data.condition', 'branchCondition:{"id":"ask"}'],
      ['graph.edges.4', 'duplicateEdge:{"from":"ask","to":"say"}'],
    ]);
  });

  it('needs exactly one start that reaches every step', () => {
    const noStart = valid();
    noStart.nodes[0] = node('start', 'say', { text: 'Hi' });
    expect(issues(noStart)).toEqual([['graph.nodes', 'startCount:{"count":0}']]);

    const island = valid();
    island.nodes.push(node('lost', 'say', { text: 'Never said' }), node('tail', 'end'));
    island.edges.push(edge('e9', 'lost', 'tail'));
    expect(issues(island)).toEqual([
      ['graph.nodes.4', 'unreachable:{"id":"lost"}'],
      ['graph.nodes.5', 'unreachable:{"id":"tail"}'],
    ]);
  });
});

describe('callWorkflowReachable', () => {
  it('follows arrows from the start, through loops, only once each', () => {
    const reached = callWorkflowReachable('a', [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'a' },
      { source: 'b', target: 'c' },
      { source: 'x', target: 'y' },
    ]);
    expect([...reached].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('callWorkflowIssuesFrom', () => {
  it('reads the field list of a BAD_USER_INPUT refusal, skipping malformed entries', () => {
    const fields = [{ field: 'graph.edges.3.data.condition', message: 'Say when' }, { field: 'name' }, null, 'x'];
    expect(callWorkflowIssuesFrom({ code: 'BAD_USER_INPUT', fields })).toEqual([{ field: 'graph.edges.3.data.condition', message: 'Say when' }]);
  });

  it('is empty for any other error', () => {
    expect(callWorkflowIssuesFrom({ code: 'FORBIDDEN', fields: [{ field: 'name', message: 'x' }] })).toEqual([]);
    expect(callWorkflowIssuesFrom({ code: 'BAD_USER_INPUT' })).toEqual([]);
    expect(callWorkflowIssuesFrom(undefined)).toEqual([]);
  });
});

describe('callWorkflowIssueTarget', () => {
  it('reads a step or arrow path, with or without a field', () => {
    expect(callWorkflowIssueTarget('graph.nodes.3.data.text')).toEqual({ scope: 'node', index: 3, field: 'text' });
    expect(callWorkflowIssueTarget('graph.edges.2.data.condition')).toEqual({ scope: 'edge', index: 2, field: 'condition' });
    expect(callWorkflowIssueTarget('graph.edges.2.source')).toEqual({ scope: 'edge', index: 2, field: 'source' });
    expect(callWorkflowIssueTarget('graph.nodes.4')).toEqual({ scope: 'node', index: 4, field: null });
  });

  it('reads a workflow field, and anything else under graph as the whole drawing', () => {
    expect(callWorkflowIssueTarget('entry_conditions')).toEqual({ scope: 'field', name: 'entry_conditions' });
    expect(callWorkflowIssueTarget('graph.nodes')).toEqual({ scope: 'graph' });
    expect(callWorkflowIssueTarget('graph')).toEqual({ scope: 'graph' });
    expect(callWorkflowIssueTarget('graph.links.1')).toEqual({ scope: 'graph' });
  });
});
